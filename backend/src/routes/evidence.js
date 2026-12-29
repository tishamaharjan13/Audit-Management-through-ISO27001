const express = require("express");
const path = require("path");
const fs = require("fs");
const db = require("../db");
const { authenticate } = require("../middleware/auth");
const asyncHandler = require("../utils/asyncHandler");

const router = express.Router();
const uploadDirectory = path.resolve(__dirname, "../../uploads");

router.use(authenticate);

// Resolve a stored upload only after checking that the signed-in user can access its audit.
async function sendEvidence(req, res, query, params) {
  const { rows } = await db.query(query, params);
  if (!rows.length || !rows[0].file_path) {
    return res.status(404).json({ message: "Evidence not found or access denied." });
  }

  // Database values are never treated as arbitrary filesystem paths.
  const storedName = path.basename(rows[0].file_path);
  const absolutePath = path.resolve(uploadDirectory, storedName);
  if (!absolutePath.startsWith(uploadDirectory + path.sep) || !fs.existsSync(absolutePath)) {
    return res.status(404).json({ message: "Evidence file is unavailable." });
  }

  return res.download(absolutePath, rows[0].file_name || storedName, (error) => {
    if (error && !res.headersSent) {
      res.status(500).json({ message: "Could not download evidence." });
    }
  });
}

const accessCondition = `
  (
    $2 = 'admin'
    OR ($2 = 'auditor' AND a.auditor_id = $3)
    OR (
      $2 = 'client'
      AND EXISTS (
        SELECT 1 FROM users client_user
        WHERE client_user.id = $3
          AND client_user.organisation_id = a.client_org_id
      )
    )
  )
`;

router.get(
  "/control/:id",
  asyncHandler(async (req, res) => {
    const controlId = Number(req.params.id);
    if (!Number.isInteger(controlId) || controlId <= 0) {
      return res.status(400).json({ message: "Invalid control ID." });
    }

    return sendEvidence(
      req,
      res,
      `SELECT ac.evidence_file_path AS file_path,
              ac.evidence_file_name AS file_name
       FROM audit_controls ac
       JOIN audits a ON a.id = ac.audit_id
       WHERE ac.id = $1 AND ${accessCondition}
       LIMIT 1`,
      [controlId, req.user.role, req.user.id],
    );
  }),
);

router.get(
  "/remediation/:id",
  asyncHandler(async (req, res) => {
    const submissionId = Number(req.params.id);
    if (!Number.isInteger(submissionId) || submissionId <= 0) {
      return res.status(400).json({ message: "Invalid submission ID." });
    }

    return sendEvidence(
      req,
      res,
      `SELECT rs.evidence_file_path AS file_path,
              rs.evidence_file_name AS file_name
       FROM remediation_submissions rs
       JOIN findings f ON f.id = rs.finding_id
       JOIN audit_controls ac ON ac.id = f.audit_control_id
       JOIN audits a ON a.id = ac.audit_id
       WHERE rs.id = $1 AND ${accessCondition}
       LIMIT 1`,
      [submissionId, req.user.role, req.user.id],
    );
  }),
);

module.exports = router;
