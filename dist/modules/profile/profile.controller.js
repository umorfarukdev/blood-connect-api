import { ObjectId } from "mongodb";
import { db } from "../../config/db.js";
const ALLOWED_BLOOD_GROUPS = [
    "A+",
    "A-",
    "B+",
    "B-",
    "AB+",
    "AB-",
    "O+",
    "O-",
];
export async function updateProfileHandler(req, res) {
    try {
        const userId = req.userId;
        const objectId = new ObjectId(userId);
        const { name, bloodGroup, district, upazila } = req.body;
        const update = {};
        if (name !== undefined)
            update.name = name.trim();
        if (bloodGroup !== undefined)
            update.bloodGroup = bloodGroup;
        if (district !== undefined)
            update.district = district.trim();
        if (upazila !== undefined)
            update.upazila = upazila.trim();
        update.updatedAt = new Date();
        const result = await db.collection("user").updateOne({ _id: objectId }, {
            $set: update,
        });
        if (!result.matchedCount) {
            return res.status(404).json({
                success: false,
                message: "User profile not found.",
            });
        }
        const user = await db.collection("user").findOne({ _id: objectId }, {
            projection: {
                password: 0,
                emailVerified: 0,
            },
        });
        return res.status(200).json({
            success: true,
            message: "Profile updated successfully.",
            data: user,
        });
    }
    catch (error) {
        console.error(error);
        return res.status(500).json({
            success: false,
            message: "Failed to update profile.",
        });
    }
}
