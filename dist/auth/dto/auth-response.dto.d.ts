import { UserRole } from '../../users/enums/user-role.enum';
export declare class AuthResponseDto {
    access_token: string;
}
export declare class UserResponseDto {
    id: string;
    email: string;
    role: UserRole;
    is_active: boolean;
    created_at: Date;
}
