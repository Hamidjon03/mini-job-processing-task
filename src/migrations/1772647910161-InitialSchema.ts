import { MigrationInterface, QueryRunner } from 'typeorm';

export class InitialSchema1772647910161 implements MigrationInterface {
    name = 'InitialSchema1772647910161';

    public async up(queryRunner: QueryRunner): Promise<void> {
        // Create enum types
        await queryRunner.query(`
            DO $$ BEGIN
                CREATE TYPE "public"."users_role_enum" AS ENUM('ADMIN', 'USER');
            EXCEPTION WHEN duplicate_object THEN null;
            END $$;
        `);

        await queryRunner.query(`
            DO $$ BEGIN
                CREATE TYPE "public"."tasks_priority_enum" AS ENUM('high', 'normal', 'low');
            EXCEPTION WHEN duplicate_object THEN null;
            END $$;
        `);

        await queryRunner.query(`
            DO $$ BEGIN
                CREATE TYPE "public"."tasks_status_enum" AS ENUM('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED', 'CANCELLED');
            EXCEPTION WHEN duplicate_object THEN null;
            END $$;
        `);

        // Create users table
        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "users" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "created_at" TIMESTAMP NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
                "email" varchar(255) NOT NULL,
                "password_hash" varchar(255) NOT NULL,
                "role" "public"."users_role_enum" NOT NULL DEFAULT 'USER',
                "is_active" boolean NOT NULL DEFAULT true,
                CONSTRAINT "UQ_users_email" UNIQUE ("email"),
                CONSTRAINT "PK_users" PRIMARY KEY ("id")
            )
        `);

        // Create tasks table
        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "tasks" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "created_at" TIMESTAMP NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
                "user_id" uuid NOT NULL,
                "type" varchar(100) NOT NULL,
                "priority" "public"."tasks_priority_enum" NOT NULL DEFAULT 'normal',
                "payload" jsonb NOT NULL DEFAULT '{}',
                "status" "public"."tasks_status_enum" NOT NULL DEFAULT 'PENDING',
                "idempotency_key" varchar(255) NOT NULL,
                "attempts" integer NOT NULL DEFAULT 0,
                "last_error" text,
                "scheduled_at" TIMESTAMP WITH TIME ZONE,
                "started_at" TIMESTAMP WITH TIME ZONE,
                "completed_at" TIMESTAMP WITH TIME ZONE,
                CONSTRAINT "UQ_tasks_idempotency_key" UNIQUE ("idempotency_key"),
                CONSTRAINT "PK_tasks" PRIMARY KEY ("id"),
                CONSTRAINT "FK_tasks_user_id" FOREIGN KEY ("user_id")
                    REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION
            )
        `);

        // Create indexes
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_tasks_user_id" ON "tasks" ("user_id")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_tasks_type" ON "tasks" ("type")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_tasks_status" ON "tasks" ("status")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_tasks_scheduled_at" ON "tasks" ("scheduled_at")`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE IF EXISTS "tasks"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "users"`);
        await queryRunner.query(`DROP TYPE IF EXISTS "public"."tasks_status_enum"`);
        await queryRunner.query(`DROP TYPE IF EXISTS "public"."tasks_priority_enum"`);
        await queryRunner.query(`DROP TYPE IF EXISTS "public"."users_role_enum"`);
    }
}
