export const AUDIT_ACTION_LABELS: Record<string, string> = {
  login: 'Tizimga kirdi',
  logout: 'Tizimdan chiqdi',
  password_changed: "Parol o'zgartirildi",
  password_change_required: 'Parol almashtirish talab qilindi',
  password_reset_sent: 'Parol tiklash havolasi yuborildi',
  username_changed: "Login o'zgartirildi",
  user_created: 'Foydalanuvchi yaratildi',
  user_updated: 'Foydalanuvchi yangilandi',
  user_activated: 'Hisob faollashtirildi',
  user_deactivated: 'Hisob faolsizlantirildi',
  user_removed: "Foydalanuvchi o'chirildi",
  role_changed: "Lavozim o'zgartirildi",
  transaction_created: 'Tranzaksiya yaratildi',
  transaction_updated: 'Tranzaksiya tahrirlandi',
  transaction_cancelled: 'Tranzaksiya bekor qilindi',
  customer_created: "Mijoz qo'shildi",
  customer_updated: 'Mijoz yangilandi',
  customer_deleted: "Mijoz o'chirildi",
  settings_updated: 'Sozlamalar yangilandi',
  report_submitted: 'Kunlik hisobot yuborildi',
  report_updated: 'Hisobot tahrirlandi',
  report_approved: 'Hisobot tasdiqlandi',
  report_rejected: 'Hisobot rad etildi',
  report_reviewed: "Hisobot ko'rib chiqildi",
  announcement_sent: 'Xabar yuborildi',
  legacy_imported: "Eski yozuvlar ko'chirildi",
};

export function getAuditActionLabel(action: string): string {
  return AUDIT_ACTION_LABELS[action] || action;
}
