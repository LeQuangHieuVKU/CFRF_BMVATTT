package com.csrflab.common;

import java.time.Instant;

public record ApiError(
        Instant timestamp,
        int status,
        String error,
        String reasonCode,
        String message,
        String path,
        String correlationId
) {
}
