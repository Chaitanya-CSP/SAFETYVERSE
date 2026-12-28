-- Durable replay protection for signed device HTTP requests.
-- Nonces are scoped to a registered signing device and retained beyond the
-- accepted request timestamp window. Expired rows are pruned during inserts.
CREATE TABLE IF NOT EXISTS device_request_nonces (
    signing_device_id UUID NOT NULL REFERENCES signing_devices(id) ON DELETE CASCADE,
    nonce VARCHAR(64) NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (signing_device_id, nonce)
);

CREATE INDEX IF NOT EXISTS idx_device_request_nonces_expiry
    ON device_request_nonces (expires_at);
