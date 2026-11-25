package com.csrflab.inspector;

import jakarta.servlet.http.HttpServletRequest;

import java.util.UUID;

public final class RequestRecordingContext {

    public static final String ATTR_CORRELATION_ID = RequestRecordingContext.class.getName() + ".CORRELATION_ID";
    public static final String ATTR_DECISION = RequestRecordingContext.class.getName() + ".DECISION";
    public static final String ATTR_REASON_CODE = RequestRecordingContext.class.getName() + ".REASON_CODE";
    public static final String ATTR_CHAIN_NAME = RequestRecordingContext.class.getName() + ".CHAIN_NAME";
    public static final String ATTR_PROTECTION_MODE = RequestRecordingContext.class.getName() + ".PROTECTION_MODE";
    public static final String ATTR_EVENT_ID = RequestRecordingContext.class.getName() + ".EVENT_ID";

    private RequestRecordingContext() {
    }

    public static String getOrInitCorrelationId(HttpServletRequest request) {
        Object existing = request.getAttribute(ATTR_CORRELATION_ID);
        if (existing instanceof String id) {
            return id;
        }
        String created = UUID.randomUUID().toString();
        request.setAttribute(ATTR_CORRELATION_ID, created);
        return created;
    }

    public static String getCorrelationId(HttpServletRequest request) {
        return getOrInitCorrelationId(request);
    }

    public static void setOutcome(HttpServletRequest request, String decision, String reasonCode) {
        request.setAttribute(ATTR_DECISION, decision);
        request.setAttribute(ATTR_REASON_CODE, reasonCode);
    }

    public static void setRouting(HttpServletRequest request, String chainName, String protectionMode) {
        request.setAttribute(ATTR_CHAIN_NAME, chainName);
        request.setAttribute(ATTR_PROTECTION_MODE, protectionMode);
    }

    public static void setEventId(HttpServletRequest request, Long eventId) {
        request.setAttribute(ATTR_EVENT_ID, eventId);
    }

    public static Long getEventId(HttpServletRequest request) {
        Object val = request.getAttribute(ATTR_EVENT_ID);
        return val instanceof Long id ? id : null;
    }
}
