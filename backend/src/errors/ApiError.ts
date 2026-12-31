export class ApiError extends Error {
    constructor(
        public readonly statusCode: number,
        public readonly code: string,
        message: string,
        public readonly details?: unknown
    ) {
        super(message);
        this.name = "ApiError";
    }

    static badRequest(message: string, code = "bad_request") {
        return new ApiError(400, code, message);
    }
    static unauthorized(message = "Unauthorized", code = "unauthorized") {
        return new ApiError(401, code, message);
    }
    static forbidden(message = "Forbidden", code = "forbidden") {
        return new ApiError(403, code, message);
    }
    static notFound(what: string) {
        return new ApiError(404, "not_found", `${what} not found`);
    }
    static conflict(message: string, code = "conflict") {
        return new ApiError(409, code, message);
    }
}
