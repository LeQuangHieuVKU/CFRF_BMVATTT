package com.csrflab.common;

import com.csrflab.inspector.RequestRecordingContext;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.validation.FieldError;
import org.springframework.web.HttpMediaTypeNotSupportedException;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import java.time.Instant;
import java.util.stream.Collectors;

@RestControllerAdvice
public class GlobalExceptionHandler {

    public static class LabDomainException extends RuntimeException {
        private final HttpStatus status;
        private final String reasonCode;

        public LabDomainException(HttpStatus status, String reasonCode, String message) {
            super(message);
            this.status = status;
            this.reasonCode = reasonCode;
        }

        public HttpStatus getStatus() {
            return status;
        }

        public String getReasonCode() {
            return reasonCode;
        }
    }

    @ExceptionHandler(LabDomainException.class)
    public ResponseEntity<ApiError> handleDomain(LabDomainException ex, HttpServletRequest request) {
        RequestRecordingContext.setOutcome(request, ex.getStatus().value() < 400 ? "ALLOWED" : "REJECTED", ex.getReasonCode());
        return build(ex.getStatus(), ex.getReasonCode(), ex.getMessage(), request);
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ApiError> handleValidation(MethodArgumentNotValidException ex, HttpServletRequest request) {
        String details = ex.getBindingResult().getFieldErrors().stream()
                .map(FieldError::getDefaultMessage)
                .collect(Collectors.joining("; "));
        RequestRecordingContext.setOutcome(request, "REJECTED", "INVALID_TRANSFER_REQUEST");
        return build(HttpStatus.BAD_REQUEST, "INVALID_TRANSFER_REQUEST", details, request);
    }

    @ExceptionHandler(HttpRequestMethodNotSupportedException.class)
    public ResponseEntity<ApiError> handleMethodNotAllowed(HttpRequestMethodNotSupportedException ex, HttpServletRequest request) {
        RequestRecordingContext.setOutcome(request, "REJECTED", "METHOD_NOT_ALLOWED");
        return build(HttpStatus.METHOD_NOT_ALLOWED, "METHOD_NOT_ALLOWED", ex.getMessage(), request);
    }

    @ExceptionHandler(HttpMediaTypeNotSupportedException.class)
    public ResponseEntity<ApiError> handleMediaType(HttpMediaTypeNotSupportedException ex, HttpServletRequest request) {
        RequestRecordingContext.setOutcome(request, "REJECTED", "CONTENT_TYPE_INVALID");
        return build(HttpStatus.UNSUPPORTED_MEDIA_TYPE, "CONTENT_TYPE_INVALID", ex.getMessage(), request);
    }

    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<ApiError> handleAccessDenied(AccessDeniedException ex, HttpServletRequest request) {
        RequestRecordingContext.setOutcome(request, "REJECTED", "INSUFFICIENT_ROLE");
        return build(HttpStatus.FORBIDDEN, "INSUFFICIENT_ROLE", "Access denied.", request);
    }

    private ResponseEntity<ApiError> build(HttpStatus status, String reasonCode, String message, HttpServletRequest request) {
        return ResponseEntity.status(status).body(new ApiError(
                Instant.now(),
                status.value(),
                status.getReasonPhrase(),
                reasonCode,
                message,
                request.getRequestURI(),
                RequestRecordingContext.getCorrelationId(request)
        ));
    }
}
