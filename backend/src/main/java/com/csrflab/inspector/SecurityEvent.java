package com.csrflab.inspector;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;

@Entity
@Table(name = "security_events")
public class SecurityEvent {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "correlation_id", nullable = false, unique = true, length = 64)
    private String correlationId;

    @Column(name = "occurred_at", nullable = false)
    private Instant occurredAt;

    @Column(name = "http_method", nullable = false, length = 16)
    private String httpMethod;

    @Column(name = "request_path", nullable = false, length = 255)
    private String requestPath;

    @Column(name = "chain_name", nullable = false, length = 64)
    private String chainName;

    @Column(name = "protection_mode", nullable = false, length = 48)
    private String protectionMode;

    @Column(name = "origin_header", length = 255)
    private String originHeader;

    @Column(name = "referer_header", length = 512)
    private String refererHeader;

    @Column(name = "sec_fetch_site", length = 32)
    private String secFetchSite;

    @Column(name = "sec_fetch_mode", length = 32)
    private String secFetchMode;

    @Column(name = "sec_fetch_dest", length = 32)
    private String secFetchDest;

    @Column(name = "content_type", length = 128)
    private String contentType;

    @Column(name = "session_cookie_present", nullable = false)
    private boolean sessionCookiePresent;

    @Column(name = "authenticated_principal_present", nullable = false)
    private boolean authenticatedPrincipalPresent;

    @Column(name = "csrf_cookie_present", nullable = false)
    private boolean csrfCookiePresent;

    @Column(name = "csrf_token_submitted", nullable = false)
    private boolean csrfTokenSubmitted;

    @Column(name = "csrf_token_transport", nullable = false, length = 24)
    private String csrfTokenTransport;

    @Column(name = "configured_samesite_mode", nullable = false, length = 16)
    private String configuredSamesiteMode;

    @Column(name = "http_status", nullable = false)
    private int httpStatus;

    @Column(name = "decision", nullable = false, length = 16)
    private String decision;

    @Column(name = "reason_code", nullable = false, length = 64)
    private String reasonCode;

    @Column(name = "latency_ms", nullable = false)
    private long latencyMs;

    public Long getId() { return id; }
    public String getCorrelationId() { return correlationId; }
    public void setCorrelationId(String correlationId) { this.correlationId = correlationId; }
    public Instant getOccurredAt() { return occurredAt; }
    public void setOccurredAt(Instant occurredAt) { this.occurredAt = occurredAt; }
    public String getHttpMethod() { return httpMethod; }
    public void setHttpMethod(String httpMethod) { this.httpMethod = httpMethod; }
    public String getRequestPath() { return requestPath; }
    public void setRequestPath(String requestPath) { this.requestPath = requestPath; }
    public String getChainName() { return chainName; }
    public void setChainName(String chainName) { this.chainName = chainName; }
    public String getProtectionMode() { return protectionMode; }
    public void setProtectionMode(String protectionMode) { this.protectionMode = protectionMode; }
    public String getOriginHeader() { return originHeader; }
    public void setOriginHeader(String originHeader) { this.originHeader = originHeader; }
    public String getRefererHeader() { return refererHeader; }
    public void setRefererHeader(String refererHeader) { this.refererHeader = refererHeader; }
    public String getSecFetchSite() { return secFetchSite; }
    public void setSecFetchSite(String secFetchSite) { this.secFetchSite = secFetchSite; }
    public String getSecFetchMode() { return secFetchMode; }
    public void setSecFetchMode(String secFetchMode) { this.secFetchMode = secFetchMode; }
    public String getSecFetchDest() { return secFetchDest; }
    public void setSecFetchDest(String secFetchDest) { this.secFetchDest = secFetchDest; }
    public String getContentType() { return contentType; }
    public void setContentType(String contentType) { this.contentType = contentType; }
    public boolean isSessionCookiePresent() { return sessionCookiePresent; }
    public void setSessionCookiePresent(boolean sessionCookiePresent) { this.sessionCookiePresent = sessionCookiePresent; }
    public boolean isAuthenticatedPrincipalPresent() { return authenticatedPrincipalPresent; }
    public void setAuthenticatedPrincipalPresent(boolean authenticatedPrincipalPresent) { this.authenticatedPrincipalPresent = authenticatedPrincipalPresent; }
    public boolean isCsrfCookiePresent() { return csrfCookiePresent; }
    public void setCsrfCookiePresent(boolean csrfCookiePresent) { this.csrfCookiePresent = csrfCookiePresent; }
    public boolean isCsrfTokenSubmitted() { return csrfTokenSubmitted; }
    public void setCsrfTokenSubmitted(boolean csrfTokenSubmitted) { this.csrfTokenSubmitted = csrfTokenSubmitted; }
    public String getCsrfTokenTransport() { return csrfTokenTransport; }
    public void setCsrfTokenTransport(String csrfTokenTransport) { this.csrfTokenTransport = csrfTokenTransport; }
    public String getConfiguredSamesiteMode() { return configuredSamesiteMode; }
    public void setConfiguredSamesiteMode(String configuredSamesiteMode) { this.configuredSamesiteMode = configuredSamesiteMode; }
    public int getHttpStatus() { return httpStatus; }
    public void setHttpStatus(int httpStatus) { this.httpStatus = httpStatus; }
    public String getDecision() { return decision; }
    public void setDecision(String decision) { this.decision = decision; }
    public String getReasonCode() { return reasonCode; }
    public void setReasonCode(String reasonCode) { this.reasonCode = reasonCode; }
    public long getLatencyMs() { return latencyMs; }
    public void setLatencyMs(long latencyMs) { this.latencyMs = latencyMs; }

    @Override
    public String toString() {
        return "SecurityEvent{" +
                "id=" + id +
                ", correlationId='" + correlationId + '\'' +
                ", httpMethod='" + httpMethod + '\'' +
                ", requestPath='" + requestPath + '\'' +
                ", protectionMode='" + protectionMode + '\'' +
                ", originHeader='" + originHeader + '\'' +
                ", refererHeader='" + refererHeader + '\'' +
                ", secFetchSite='" + secFetchSite + '\'' +
                ", sessionCookiePresent=" + sessionCookiePresent +
                ", csrfCookiePresent=" + csrfCookiePresent +
                ", csrfTokenSubmitted=" + csrfTokenSubmitted +
                ", csrfTokenTransport='" + csrfTokenTransport + '\'' +
                ", httpStatus=" + httpStatus +
                ", decision='" + decision + '\'' +
                ", reasonCode='" + reasonCode + '\'' +
                '}';
    }
}
