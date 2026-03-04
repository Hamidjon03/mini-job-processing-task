import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from './auth/auth.module';
import { validate } from './config/env.validation';
import { getTypeOrmConfig } from './config/typeorm.config';
import { TasksModule } from './tasks/tasks.module';
import { UsersModule } from './users/users.module';

@Module({
  imports: [
    // Global config — validates .env at startup
    ConfigModule.forRoot({
      isGlobal: true,
      validate,
    }),

    // PostgreSQL connection
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: getTypeOrmConfig,
    }),

    // Feature modules
    UsersModule,
    AuthModule,
    TasksModule,
  ],
})
export class AppModule { }
