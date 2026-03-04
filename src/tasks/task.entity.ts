import {
    Column,
    Entity,
    Index,
    JoinColumn,
    ManyToOne,
} from 'typeorm';
import { BaseEntity } from '../common/entities/base.entity';
import { User } from '../users/user.entity';
import { TaskPriority } from './enums/task-priority.enum';
import { TaskStatus } from './enums/task-status.enum';

@Entity('tasks')
export class Task extends BaseEntity {
    @Index()
    @Column({ type: 'uuid', name: 'user_id' })
    userId: string;

    @ManyToOne(() => User, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'user_id' })
    user: User;

    @Index()
    @Column({ type: 'varchar', length: 100 })
    type: string;

    @Column({
        type: 'enum',
        enum: TaskPriority,
        default: TaskPriority.NORMAL,
    })
    priority: TaskPriority;

    @Column({ type: 'jsonb', default: {} })
    payload: Record<string, unknown>;

    @Index()
    @Column({
        type: 'enum',
        enum: TaskStatus,
        default: TaskStatus.PENDING,
    })
    status: TaskStatus;

    @Index({ unique: true })
    @Column({ type: 'varchar', length: 255, unique: true, name: 'idempotency_key' })
    idempotencyKey: string;

    @Column({ type: 'int', default: 0 })
    attempts: number;

    @Column({ type: 'text', nullable: true, name: 'last_error' })
    lastError: string | null;

    @Index()
    @Column({ type: 'timestamptz', nullable: true, name: 'scheduled_at' })
    scheduledAt: Date | null;

    @Column({ type: 'timestamptz', nullable: true, name: 'started_at' })
    startedAt: Date | null;

    @Column({ type: 'timestamptz', nullable: true, name: 'completed_at' })
    completedAt: Date | null;
}
