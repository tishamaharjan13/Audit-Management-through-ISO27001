-- Align an existing database with the evidence upload fields used by the current API.
-- Safe to run repeatedly; existing audit and remediation records are preserved.

ALTER TABLE audit_controls
  ADD COLUMN IF NOT EXISTS evidence_file_name VARCHAR(255),
  ADD COLUMN IF NOT EXISTS evidence_file_path VARCHAR(255),
  ADD COLUMN IF NOT EXISTS evidence_uploaded_at TIMESTAMP;

ALTER TABLE remediation_submissions
  ADD COLUMN IF NOT EXISTS evidence_file_name VARCHAR(255),
  ADD COLUMN IF NOT EXISTS evidence_file_path VARCHAR(255);
