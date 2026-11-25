package com.csrflab.common;

import org.springframework.stereotype.Service;

import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;

@Service
public class LabSettingsService {

    public enum SameSiteMode {
        STRICT("Strict"),
        LAX("Lax"),
        NONE("None");

        private final String attributeValue;

        SameSiteMode(String attributeValue) {
            this.attributeValue = attributeValue;
        }

        public String getAttributeValue() {
            return attributeValue;
        }
    }

    private final AtomicReference<SameSiteMode> sameSiteMode = new AtomicReference<>(SameSiteMode.LAX);
    private final AtomicBoolean allowMissingReferer = new AtomicBoolean(false);
    private final AtomicBoolean fetchMetadataFallbackToOrigin = new AtomicBoolean(false);
    private final LabProperties labProperties;

    public LabSettingsService(LabProperties labProperties) {
        this.labProperties = labProperties;
    }

    public SameSiteMode getSameSiteMode() {
        return sameSiteMode.get();
    }

    public void setSameSiteMode(SameSiteMode mode) {
        if (mode != null) {
            sameSiteMode.set(mode);
        }
    }

    public boolean isAllowMissingReferer() {
        return allowMissingReferer.get();
    }

    public void setAllowMissingReferer(boolean enabled) {
        allowMissingReferer.set(enabled);
    }

    public boolean isFetchMetadataFallbackToOrigin() {
        return fetchMetadataFallbackToOrigin.get();
    }

    public void setFetchMetadataFallbackToOrigin(boolean enabled) {
        fetchMetadataFallbackToOrigin.set(enabled);
    }

    public boolean isVulnerableEnabled() {
        return labProperties.getLab().isVulnerableEnabled();
    }
}
