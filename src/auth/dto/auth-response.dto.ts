import { ApiProperty } from '@nestjs/swagger';
import { UserRole } from '../../users/enums/user-role.enum';

export class AuthResponseDto {
    @ApiProperty({ example: 'eyJhbGciOiJIUzI1NiIs...' })
    access_token: string;
}

export class UserResponseDto {
    @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440000' })
    id: string;

    @ApiProperty({ example: 'user@example.com' })
    email: string;

    @ApiProperty({ enum: UserRole, example: UserRole.USER })
    role: UserRole;

    @ApiProperty({ example: true })
    is_active: boolean;

    @ApiProperty({ example: '2026-03-04T12:00:00Z' })
    created_at: Date;
}
