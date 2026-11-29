package com.bookmarked.common;

import org.slf4j.MDC;

import java.time.Instant;
import java.util.Map;

/**
 * The one error shape every endpoint returns. {@code requestId} matches the
 * X-Request-Id response header and the server logs, so a reported error can be traced.
 */
public record ApiError(
        int status,
        String error,
        String message,
        Map<String, String> fieldErrors,
        String path,
        Instant timestamp,
        String requestId
) {
    public static ApiError of(int status, String error, String message, String path) {
        return new ApiError(status, error, message, null, path, Instant.now(), MDC.get(RequestIdFilter.MDC_KEY));
    }

    public static ApiError withFields(int status, String error, String message, Map<String, String> fieldErrors,
                                      String path) {
        return new ApiError(status, error, message, fieldErrors, path, Instant.now(), MDC.get(RequestIdFilter.MDC_KEY));
    }
}
