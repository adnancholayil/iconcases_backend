const fs = require('fs');
const path = require('path');

function resolveUploadRoot() {
  if (process.env.UPLOAD_DIR && process.env.UPLOAD_DIR.trim()) {
    return path.resolve(process.env.UPLOAD_DIR.trim());
  }
  const siblingFrontendUploads = path.resolve(__dirname, '../../../frontend/public/uploads');
  const siblingFrontendRoot = path.resolve(__dirname, '../../../frontend/public');
  if (fs.existsSync(siblingFrontendRoot)) {
    return siblingFrontendUploads;
  }
  return path.resolve(__dirname, '../../uploads');
}

const UPLOAD_ROOT = resolveUploadRoot();
fs.mkdirSync(UPLOAD_ROOT, { recursive: true });

module.exports = UPLOAD_ROOT;
