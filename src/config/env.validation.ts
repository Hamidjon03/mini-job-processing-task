import { plainToInstance } from 'class-transformer';
import {
    IsEnum,
    IsNotEmpty,
    IsNumber,
    IsOptional,
    IsString,
    Max,
    Min,
    validateSync,
} from 'class-validator';

enum Environment {
    Development = 'development',
    Production = 'production',
    Test = 'test',
}

class EnvironmentVariables {
    @IsEnum(Environment)
    NODE_ENV: Environment = Environment.Development;

    @IsNumber()
    @Min(1)
    @Max(65535)
    PORT: number = 3000;

    // Database
    @IsString()
    @IsNotEmpty()
    DB_HOST: string;

    @IsNumber()
    @Min(1)
    @Max(65535)
    DB_PORT: number;

    @IsString()
    @IsNotEmpty()
    DB_USERNAME: string;

    @IsString()
    @IsNotEmpty()
    DB_PASSWORD: string;

    @IsString()
    @IsNotEmpty()
    DB_DATABASE: string;

    // Redis — optional until Worker phase
    @IsOptional()
    @IsString()
    REDIS_HOST?: string;

    @IsOptional()
    @IsNumber()
    @Min(1)
    @Max(65535)
    REDIS_PORT?: number;

    // JWT
    @IsString()
    @IsNotEmpty()
    JWT_SECRET: string;

    @IsNumber()
    @Min(900) // minimum 15 minutes
    @Max(3600) // maximum 60 minutes
    JWT_EXPIRATION: number;
}

export function validate(config: Record<string, unknown>) {
    const validatedConfig = plainToInstance(EnvironmentVariables, config, {
        enableImplicitConversion: true,
    });

    const errors = validateSync(validatedConfig, {
        skipMissingProperties: false,
    });

    if (errors.length > 0) {
        throw new Error(
            `Environment configuration validation failed:\n${errors.toString()}`,
        );
    }

    return validatedConfig;
}
