-- ممیزی غیرقابل‌ویرایش (T19): هر UPDATE/DELETE روی admin_audit_logs ⇒ خطا، حتی برای نقش مالک اپ.
-- idempotent؛ پس از db:migrate اجرا شود:  npm run db:harden
CREATE OR REPLACE FUNCTION admin_audit_logs_immutable() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'admin_audit_logs is append-only';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS admin_audit_logs_no_update ON admin_audit_logs;
CREATE TRIGGER admin_audit_logs_no_update
  BEFORE UPDATE OR DELETE ON admin_audit_logs
  FOR EACH ROW EXECUTE FUNCTION admin_audit_logs_immutable();

DROP TRIGGER IF EXISTS admin_audit_logs_no_truncate ON admin_audit_logs;
CREATE TRIGGER admin_audit_logs_no_truncate
  BEFORE TRUNCATE ON admin_audit_logs
  FOR EACH STATEMENT EXECUTE FUNCTION admin_audit_logs_immutable();
