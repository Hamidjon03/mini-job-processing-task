import { UserRole } from './enums/user-role.enum';
export declare class User {
    id: string;
    email: string;
    password_hash: string;
    role: UserRole;
    is_active: boolean;
    created_at: Date;
    updated_at: Date;
}
