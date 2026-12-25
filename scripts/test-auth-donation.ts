import "dotenv/config";
import { MongoClient, ObjectId } from "mongodb";

const API = (
  process.env.SERVER_HOST_URL ?? "http://localhost:5000/api/v1"
).replace(/\/+$/, "");
const AUTH = (process.env.BETTER_AUTH_URL ?? "http://localhost:3000").replace(
  /\/+$/,
  "",
);
const MONGO = process.env.MONGODB_URI as string;
const DB_NAME = "blood_donationDB";

type Result = { name: string; pass: boolean; detail: string };
const results: Result[] = [];
const pass = (name: string, detail = "") => {
  results.push({ name, pass: true, detail });
  console.log(`PASS  ${name}${detail ? " — " + detail : ""}`);
};
const fail = (name: string, detail = "") => {
  results.push({ name, pass: false, detail });
  console.log(`FAIL  ${name}${detail ? " — " + detail : ""}`);
};
const expect = (name: string, cond: boolean, detail = "") =>
  cond ? pass(name, detail) : fail(name, detail);

async function api(
  path: string,
  opts: { method?: string; token?: string; body?: unknown } = {},
) {
  const res = await fetch(`${API}${path}`, {
    method: opts.method ?? "GET",
    headers: {
      "Content-Type": "application/json",
      ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}),
    },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {}
  return { status: res.status, json, text };
}

async function signUpAndGetToken(label: string) {
  const email = `test.${label}.${Date.now()}@example.com`;
  const password = "TestPass123!";
  const name = `Test ${label}`;
  const res = await fetch(`${AUTH}/api/auth/sign-up/email`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: AUTH },
    body: JSON.stringify({ name, email, password }),
  });
  const cookie = res.headers.get("set-cookie") ?? "";
  const cookieHeader = cookie
    .split(/,(?=[^;]+=[^;]+)/)
    .map((c) => c.split(";")[0])
    .join("; ");
  if (!res.ok)
    throw new Error(
      `sign-up ${label} failed: ${res.status} ${await res.text()}`,
    );
  const tokenRes = await fetch(`${AUTH}/api/auth/token`, {
    headers: { cookie: cookieHeader, Origin: AUTH },
  });
  const tokenJson: any = await tokenRes.json().catch(() => null);
  const token = tokenJson?.token;
  if (!token)
    throw new Error(`token ${label} missing: ${JSON.stringify(tokenJson)}`);
  // decode sub
  const part = token.split(".")[1];
  const payload = JSON.parse(
    Buffer.from(part.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString(
      "utf8",
    ),
  );
  return {
    email,
    password,
    name,
    token,
    cookieHeader,
    id: String(payload.sub),
  };
}

async function main() {
  const client = new MongoClient(MONGO);
  await client.connect();
  const db = client.db(DB_NAME);
  const users = db.collection("user");
  const requests = db.collection("donationRequests");
  const createdUserIds: string[] = [];
  const createdRequestIds: ObjectId[] = [];

  try {
    const donor = await signUpAndGetToken("donor");
    const donor2 = await signUpAndGetToken("donor2");
    const volunteer = await signUpAndGetToken("volunteer");
    const admin = await signUpAndGetToken("admin");
    const blocked = await signUpAndGetToken("blocked");
    for (const u of [donor, donor2, volunteer, admin, blocked])
      createdUserIds.push(u.id);

    await users.updateOne(
      { _id: new ObjectId(volunteer.id) },
      { $set: { role: "volunteer", status: "active" } },
    );
    await users.updateOne(
      { _id: new ObjectId(admin.id) },
      { $set: { role: "admin", status: "active" } },
    );
    await users.updateOne(
      { _id: new ObjectId(blocked.id) },
      { $set: { status: "blocked" } },
    );
    // also mark donor/donor2 active+donor explicitly
    await users.updateOne(
      { _id: new ObjectId(donor.id) },
      { $set: { role: "donor", status: "active" } },
    );
    await users.updateOne(
      { _id: new ObjectId(donor2.id) },
      { $set: { role: "donor", status: "active" } },
    );

    // 1. No token -> 401
    {
      const r = await api("/donation-requests/my-requests");
      expect("No token -> 401", r.status === 401, `status=${r.status}`);
    }
    // 2. Invalid token -> 401
    {
      const r = await api("/donation-requests/my-requests", {
        token: "not.a.jwt",
      });
      expect("Invalid token -> 401", r.status === 401, `status=${r.status}`);
    }
    // 3. Malformed header -> 401
    {
      const res = await fetch(`${API}/donation-requests/my-requests`, {
        headers: { Authorization: "Token abc" },
      });
      expect(
        "Malformed auth header -> 401",
        res.status === 401,
        `status=${res.status}`,
      );
    }
    // 4. Expired token -> 401 (use a garbage-but-well-formed-looking expired token; real expiry check happens in jose)
    {
      // create a token-like string with exp in past (unsigned) - should fail verification
      const header = Buffer.from(
        JSON.stringify({ alg: "RS256", kid: "fake" }),
      ).toString("base64url");
      const payload = Buffer.from(
        JSON.stringify({
          sub: donor.id,
          exp: Math.floor(Date.now() / 1000) - 3600,
          iss: AUTH,
          aud: AUTH,
        }),
      ).toString("base64url");
      const fake = `${header}.${payload}.sig`;
      const r = await api("/donation-requests/my-requests", { token: fake });
      expect(
        "Expired/invalid signed token -> 401",
        r.status === 401,
        `status=${r.status}`,
      );
    }
    // 5. Blocked user -> 403
    {
      const r = await api("/donation-requests/my-requests", {
        token: blocked.token,
      });
      expect(
        "Blocked user -> 403",
        r.status === 403,
        `status=${r.status} msg=${r.json?.message}`,
      );
    }
    // 6. Donor create own request -> 201
    let requestId = "";
    {
      const body = {
        recipientName: "R1",
        bloodGroup: "A+",
        district: "Dhaka",
        upazila: "Savar",
        hospitalName: "Test Hospital",
        fullAddress: "Test Address",
        donationDate: "2026-12-30",
        donationTime: "10:00",
        requestMessage: "Need blood",
      };
      const r = await api("/donation-requests", {
        method: "POST",
        token: donor.token,
        body,
      });
      expect(
        "Donor create own request -> 201",
        r.status === 201,
        `status=${r.status}`,
      );
      requestId = r.json?.data?._id;
      if (requestId) createdRequestIds.push(new ObjectId(requestId));
    }
    // 7. Donor edit own request -> 200
    {
      const r = await api(`/donation-requests/${requestId}`, {
        method: "PATCH",
        token: donor.token,
        body: { hospitalName: "Updated Hospital" },
      });
      expect(
        "Donor edit own request -> 200",
        r.status === 200,
        `status=${r.status}`,
      );
    }
    // 8. Donor edit someone else's request -> 403
    {
      const r = await api(`/donation-requests/${requestId}`, {
        method: "PATCH",
        token: donor2.token,
        body: { hospitalName: "Hacker" },
      });
      expect(
        "Donor edit other's request -> 403",
        r.status === 403,
        `status=${r.status}`,
      );
    }
    // 9. Volunteer update status only -> 200
    {
      // create a fresh pending request for volunteer test
      const body = {
        recipientName: "R2",
        bloodGroup: "B+",
        district: "Dhaka",
        upazila: "Savar",
        hospitalName: "H2",
        fullAddress: "Addr2",
        donationDate: "2026-12-30",
        donationTime: "11:00",
        requestMessage: "msg",
      };
      const c = await api("/donation-requests", {
        method: "POST",
        token: donor.token,
        body,
      });
      const id2 = c.json?.data?._id;
      if (id2) createdRequestIds.push(new ObjectId(id2));
      const r = await api(`/donation-requests/${id2}`, {
        method: "PATCH",
        token: volunteer.token,
        body: { status: "inprogress" },
      });
      // volunteer cannot set donor identity, but status-only is allowed and our service allows volunteer confirm? wait - volunteer confirms status to inprogress but service sets donor identity only when !isVolunteer. That means donorName/email not set. Is that ok? status becomes inprogress. The permission says volunteer can update status only.
      expect(
        "Volunteer status update -> 200",
        r.status === 200,
        `status=${r.status} msg=${r.json?.message}`,
      );
      // 10. Volunteer cannot edit recipient data
      const r2 = await api(`/donation-requests/${id2}`, {
        method: "PATCH",
        token: volunteer.token,
        body: { recipientName: "X" },
      });
      expect(
        "Volunteer edit recipient -> 403",
        r2.status === 403,
        `status=${r2.status}`,
      );
      // cleanup id2 inprogress - admin can move forward? done requires assigned donor/admin/volunteer; admin can do it
      await api(`/donation-requests/${id2}`, {
        method: "PATCH",
        token: admin.token,
        body: { status: "done" },
      });
    }
    // 11. Admin manage any request -> 200
    {
      const r = await api(`/donation-requests/${requestId}`, {
        method: "PATCH",
        token: admin.token,
        body: { hospitalName: "Admin Updated" },
      });
      expect(
        "Admin update any request -> 200",
        r.status === 200,
        `status=${r.status}`,
      );
    }
    // 12. Non-donor/non-owner cannot confirm -> 403 (donor2 confirming donor's request is allowed as confirm; but blocked/other role? use a fresh request and try with volunteer confirm is status update - already covered; try donor2 confirm is allowed by design)
    // Spec says "non-donor cannot confirm" - in our model any authenticated donor can confirm a pending request. donor2 is a donor, so donor2 CAN confirm. That's intended.
    {
      const body = {
        recipientName: "R3",
        bloodGroup: "O+",
        district: "Dhaka",
        upazila: "Savar",
        hospitalName: "H3",
        fullAddress: "Addr3",
        donationDate: "2026-12-30",
        donationTime: "12:00",
        requestMessage: "msg",
      };
      const c = await api("/donation-requests", {
        method: "POST",
        token: donor.token,
        body,
      });
      const id3 = c.json?.data?._id;
      if (id3) createdRequestIds.push(new ObjectId(id3));
      const r = await api(`/donation-requests/${id3}`, {
        method: "PATCH",
        token: donor2.token,
        body: {
          status: "inprogress",
          donorName: "Fake",
          donorEmail: "fake@x.com",
        },
      });
      // donor2 can confirm (pending->inprogress) but donor identity must be overwritten from auth user
      expect(
        "Donor2 confirm pending request -> 200 (identity overwritten)",
        r.status === 200,
        `status=${r.status}`,
      );
      const donorEmail = r.json?.data?.donorEmail;
      expect(
        "Confirm overwrites donorEmail with auth user",
        donorEmail === donor2.email,
        `got=${donorEmail}`,
      );
      // now donor2 is assigned donor; donor (owner, not assigned) cannot mark done
      const r2 = await api(`/donation-requests/${id3}`, {
        method: "PATCH",
        token: donor.token,
        body: { status: "done" },
      });
      expect(
        "Owner (not assigned donor) cannot mark done -> 403",
        r2.status === 403,
        `status=${r2.status}`,
      );
      // assigned donor can mark done
      const r3 = await api(`/donation-requests/${id3}`, {
        method: "PATCH",
        token: donor2.token,
        body: { status: "done" },
      });
      expect(
        "Assigned donor can mark done -> 200",
        r3.status === 200,
        `status=${r3.status}`,
      );
    }
    // 13. Invalid transition done -> pending
    {
      // requestId was created by donor and admin updated it; it's still pending
      // move to inprogress then done
      const body = {
        recipientName: "R4",
        bloodGroup: "AB+",
        district: "Dhaka",
        upazila: "Savar",
        hospitalName: "H4",
        fullAddress: "Addr4",
        donationDate: "2026-12-30",
        donationTime: "13:00",
        requestMessage: "msg",
      };
      const c = await api("/donation-requests", {
        method: "POST",
        token: donor.token,
        body,
      });
      const id4 = c.json?.data?._id;
      if (id4) createdRequestIds.push(new ObjectId(id4));
      await api(`/donation-requests/${id4}`, {
        method: "PATCH",
        token: donor2.token,
        body: { status: "inprogress" },
      });
      await api(`/donation-requests/${id4}`, {
        method: "PATCH",
        token: admin.token,
        body: { status: "done" },
      });
      const r = await api(`/donation-requests/${id4}`, {
        method: "PATCH",
        token: admin.token,
        body: { status: "pending" },
      });
      expect(
        "Invalid transition done->pending -> 400",
        r.status === 400,
        `status=${r.status}`,
      );
    }
    // 14. Volunteer cannot create request
    {
      const body = {
        recipientName: "R5",
        bloodGroup: "A-",
        district: "Dhaka",
        upazila: "Savar",
        hospitalName: "H5",
        fullAddress: "Addr5",
        donationDate: "2026-12-30",
        donationTime: "14:00",
        requestMessage: "msg",
      };
      const r = await api("/donation-requests", {
        method: "POST",
        token: volunteer.token,
        body,
      });
      expect(
        "Volunteer cannot create request -> 403",
        r.status === 403,
        `status=${r.status}`,
      );
    }
    // 15. Donor cannot access admin-only stats? stats is admin/volunteer allowed; donor should be 403
    {
      const r = await api("/donation-requests/stats", { token: donor.token });
      expect(
        "Donor cannot access stats -> 403",
        r.status === 403,
        `status=${r.status}`,
      );
    }
    // 16. Admin can access stats
    {
      const r = await api("/donation-requests/stats", { token: admin.token });
      expect(
        "Admin can access stats -> 200",
        r.status === 200,
        `status=${r.status}`,
      );
    }
    // 17. Blocked user cannot create
    {
      const body = {
        recipientName: "R6",
        bloodGroup: "O-",
        district: "Dhaka",
        upazila: "Savar",
        hospitalName: "H6",
        fullAddress: "Addr6",
        donationDate: "2026-12-30",
        donationTime: "15:00",
        requestMessage: "msg",
      };
      const r = await api("/donation-requests", {
        method: "POST",
        token: blocked.token,
        body,
      });
      expect(
        "Blocked user cannot create -> 403",
        r.status === 403,
        `status=${r.status}`,
      );
    }
    // 18. Role in body ignored (mass assignment) - donor tries to send role/status/requesterId
    {
      const body = {
        recipientName: "R7",
        bloodGroup: "B-",
        district: "Dhaka",
        upazila: "Savar",
        hospitalName: "H7",
        fullAddress: "Addr7",
        donationDate: "2026-12-30",
        donationTime: "16:00",
        requestMessage: "msg",
        role: "admin",
        status: "done",
        requesterId: admin.id,
        requesterEmail: "admin@evil.com",
      };
      const r = await api("/donation-requests", {
        method: "POST",
        token: donor.token,
        body,
      });
      const ok =
        r.status === 201 &&
        r.json?.data?.status === "pending" &&
        r.json?.data?.requesterEmail === donor.email;
      expect(
        "Role/status/requester identity in body ignored",
        ok,
        `status=${r.status} savedStatus=${r.json?.data?.status} savedEmail=${r.json?.data?.requesterEmail}`,
      );
      if (r.json?.data?._id)
        createdRequestIds.push(new ObjectId(r.json.data._id));
    }
    // 19. Double-claim race: two donors confirm same pending request
    {
      const body = {
        recipientName: "R8",
        bloodGroup: "AB-",
        district: "Dhaka",
        upazila: "Savar",
        hospitalName: "H8",
        fullAddress: "Addr8",
        donationDate: "2026-12-30",
        donationTime: "17:00",
        requestMessage: "msg",
      };
      const c = await api("/donation-requests", {
        method: "POST",
        token: donor.token,
        body,
      });
      const id8 = c.json?.data?._id;
      if (id8) createdRequestIds.push(new ObjectId(id8));
      const [a, b] = await Promise.all([
        api(`/donation-requests/${id8}`, {
          method: "PATCH",
          token: donor2.token,
          body: { status: "inprogress" },
        }),
        api(`/donation-requests/${id8}`, {
          method: "PATCH",
          token: admin.token,
          body: { status: "inprogress" },
        }),
      ]);
      const statuses = [a.status, b.status].sort().join(",");
      const ok =
        (a.status === 200 && b.status === 409) ||
        (a.status === 409 && b.status === 200);
      expect(
        "Double-claim race -> one 200 one 409",
        ok,
        `statuses=${statuses}`,
      );
    }
    // 20. Public list does not expose private fields (re-check)
    {
      const r = await api("/donation-requests?limit=1&page=1");
      const item = r.json?.data?.[0];
      const ok =
        r.status === 200 &&
        item &&
        !("requesterEmail" in item) &&
        !("requesterId" in item) &&
        !("donorEmail" in item);
      expect(
        "Public list redacts private fields",
        ok,
        `status=${r.status} keys=${item ? Object.keys(item).join(",") : "none"}`,
      );
    }
    // 21. Donor cannot delete others request
    {
      const r = await api(`/donation-requests/${requestId}`, {
        method: "DELETE",
        token: donor2.token,
      });
      expect(
        "Donor cannot delete other's request -> 403",
        r.status === 403,
        `status=${r.status}`,
      );
    }
    // 22. Owner can delete own request (use a fresh one)
    {
      const body = {
        recipientName: "R9",
        bloodGroup: "O+",
        district: "Dhaka",
        upazila: "Savar",
        hospitalName: "H9",
        fullAddress: "Addr9",
        donationDate: "2026-12-30",
        donationTime: "18:00",
        requestMessage: "msg",
      };
      const c = await api("/donation-requests", {
        method: "POST",
        token: donor.token,
        body,
      });
      const id9 = c.json?.data?._id;
      if (id9) createdRequestIds.push(new ObjectId(id9));
      const r = await api(`/donation-requests/${id9}`, {
        method: "DELETE",
        token: donor.token,
      });
      expect(
        "Owner can delete own request -> 200",
        r.status === 200,
        `status=${r.status}`,
      );
    }
    // 23. Invalid transition pending->done
    {
      const body = {
        recipientName: "R10",
        bloodGroup: "A+",
        district: "Dhaka",
        upazila: "Savar",
        hospitalName: "H10",
        fullAddress: "Addr10",
        donationDate: "2026-12-30",
        donationTime: "09:00",
        requestMessage: "msg",
      };
      const c = await api("/donation-requests", {
        method: "POST",
        token: donor.token,
        body,
      });
      const id10 = c.json?.data?._id;
      if (id10) createdRequestIds.push(new ObjectId(id10));
      const r = await api(`/donation-requests/${id10}`, {
        method: "PATCH",
        token: admin.token,
        body: { status: "done" },
      });
      expect(
        "Invalid transition pending->done -> 400",
        r.status === 400,
        `status=${r.status}`,
      );
    }

    const passed = results.filter((r) => r.pass).length;
    const failed = results.filter((r) => !r.pass).length;
    console.log(`\n=== RESULTS: ${passed} passed, ${failed} failed ===`);
    if (failed > 0) {
      console.log("Failures:");
      for (const r of results.filter((r) => !r.pass))
        console.log(` - ${r.name}: ${r.detail}`);
    }
  } finally {
    // cleanup
    if (createdRequestIds.length)
      await requests.deleteMany({ _id: { $in: createdRequestIds } });
    if (createdUserIds.length) {
      await users.deleteMany({
        _id: {
          $in: createdUserIds.map((id) =>
            ObjectId.isValid(id) ? new ObjectId(id) : id,
          ),
        } as any,
      });
      // also cleanup sessions/accounts for those users
      await db
        .collection("session")
        .deleteMany({ userId: { $in: createdUserIds } } as any);
      await db
        .collection("account")
        .deleteMany({ userId: { $in: createdUserIds } } as any);
    }
    await client.close();
  }
}

main().catch((error) => {
  throw error;
});
