"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.MockService = void 0;
const common_1 = require("@nestjs/common");
let MockService = class MockService {
    async processTask(taskPayload) {
        const delay = Math.floor(Math.random() * 3000) + 2000;
        await new Promise(resolve => setTimeout(resolve, delay));
        const randomResult = Math.random() < 0.75 ? "success" : "failure";
        if (randomResult === "success") {
            return { status: "success", data: `Processed task with payload: ${JSON.stringify(taskPayload)}` };
        }
        else {
            throw new Error(`Failed to process task with payload: ${JSON.stringify(taskPayload)}`);
        }
    }
};
exports.MockService = MockService;
exports.MockService = MockService = __decorate([
    (0, common_1.Injectable)()
], MockService);
//# sourceMappingURL=mock.service.js.map