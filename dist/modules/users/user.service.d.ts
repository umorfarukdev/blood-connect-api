type UserStatus = "active" | "blocked";
export declare function updateUserStatus(input: {
    actorId: string;
    targetUserId: string;
    status: UserStatus;
}): Promise<{
    id: string;
    name: string;
    email: string;
    status: UserStatus;
}>;
export {};
