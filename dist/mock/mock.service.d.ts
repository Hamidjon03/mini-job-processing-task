export declare class MockService {
    processTask(taskPayload: any): Promise<{
        status: string;
        data: string;
    }>;
}
