package com.csrflab.common;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

import java.util.List;

@Component
@ConfigurationProperties(prefix = "app")
public class LabProperties {

    private SecurityProps security = new SecurityProps();
    private LabProps lab = new LabProps();

    public SecurityProps getSecurity() {
        return security;
    }

    public void setSecurity(SecurityProps security) {
        this.security = security;
    }

    public LabProps getLab() {
        return lab;
    }

    public void setLab(LabProps lab) {
        this.lab = lab;
    }

    public static class SecurityProps {
        private List<String> trustedOrigins = List.of("http://localhost:5173");
        private String hmacSecret = "local-dev-only-csrf-lab-hmac-secret-32-bytes-minimum";

        public List<String> getTrustedOrigins() {
            return trustedOrigins;
        }

        public void setTrustedOrigins(List<String> trustedOrigins) {
            this.trustedOrigins = trustedOrigins;
        }

        public String getHmacSecret() {
            return hmacSecret;
        }

        public void setHmacSecret(String hmacSecret) {
            this.hmacSecret = hmacSecret;
        }
    }

    public static class LabProps {
        private boolean vulnerableEnabled = false;

        public boolean isVulnerableEnabled() {
            return vulnerableEnabled;
        }

        public void setVulnerableEnabled(boolean vulnerableEnabled) {
            this.vulnerableEnabled = vulnerableEnabled;
        }
    }
}
