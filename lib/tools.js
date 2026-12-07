"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.postRequest = void 0;
const node_fetch_1 = __importDefault(require("node-fetch"));
async function postRequest({ url, data, headers, }) {
    await (0, node_fetch_1.default)(url, {
        method: 'post',
        body: JSON.stringify(data),
        headers: { 'Content-Type': 'application/json', ...headers },
    });
}
exports.postRequest = postRequest;
