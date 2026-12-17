import React from 'react';
import { formatRs, formatDate } from '@/lib/format';
import { MessageCircle } from 'lucide-react';
import { buttonClass } from './ui';

interface WhatsAppButtonProps {
  customerName: string;
  phone?: string | null;
  outstanding: number;
  dueDate?: string | null;
  compact?: boolean;
}

/** The WhatsApp link with the payment reminder filled in */
export function reminderUrl({ customerName, phone, outstanding, dueDate }: Omit<WhatsAppButtonProps, 'compact'>) {
  // Digits only; local 03xx numbers become 92 3xx
  let cleanPhone = phone ? phone.replace(/[^0-9]/g, '') : '';
  if (cleanPhone.startsWith('03')) {
    cleanPhone = '92' + cleanPhone.slice(1);
  }

  const duePart = dueDate ? `, due on ${formatDate(dueDate)}` : '';
  const message = `Assalam o Alaikum ${customerName},\n\nThis is a reminder that your outstanding balance is ${formatRs(outstanding)}${duePart}.\n\nPlease arrange the payment at your earliest convenience. Thank you.`;
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
}

/**
 * Opens WhatsApp with a pre-filled payment reminder. Hidden when nothing is owed.
 */
export function WhatsAppButton({ compact = false, ...reminder }: WhatsAppButtonProps) {
  if (reminder.outstanding <= 0) return null;
  const { phone } = reminder;

  return (
    <a
      href={reminderUrl(reminder)}
      target="_blank"
      rel="noopener noreferrer"
      title={phone ? `Send reminder to ${phone}` : 'Open reminder in WhatsApp'}
      aria-label="Send WhatsApp reminder"
      className={
        compact
          ? 'w-10 h-10 lg:w-8 lg:h-8 rounded-md text-emerald-700 hover:bg-emerald-50 inline-flex items-center justify-center'
          : buttonClass('secondary')
      }
    >
      <MessageCircle className="w-4 h-4 text-emerald-600" />
      {!compact && <span className="hidden sm:inline">Reminder</span>}
    </a>
  );
}
