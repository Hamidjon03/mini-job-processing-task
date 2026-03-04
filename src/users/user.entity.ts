import { Column, Entity } from 'typeorm';
import { BaseEntity } from '../common/entities/base.entity';
import { UserRole } from './enums/user-role.enum';

@Entity('users')
export class User extends BaseEntity {
    @Column({ type: 'varchar', length: 255, unique: true })
    email: string;

    @Column({ type: 'varchar', length: 255, name: 'password_hash' })
    passwordHash: string;

    @Column({
        type: 'enum',
        enum: UserRole,
        default: UserRole.USER,
    })
    role: UserRole;

    @Column({ type: 'boolean', default: true, name: 'is_active' })
    isActive: boolean;
}
