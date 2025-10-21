import { SQSClient, SendMessageCommand } from '@aws-sdk/client-sqs';
import nodemailer from 'nodemailer';
import { generateReservationICS } from './calendar';

type ReservationNotificationType = 'RESERVATION_CONFIRMED' | 'RESERVATION_CANCELLED';

interface NotificationAttachment {
  filename: string;
  contentType: string;
  contentBase64: string;
}

interface ReservationNotificationMessage {
  type: ReservationNotificationType;
  payload: {
    to: string;
    subject: string;
    text: string;
    html?: string;
    metadata?: Record<string, unknown>;
    attachments?: NotificationAttachment[];
  };
}

const queueUrl = process.env.NOTIFICATIONS_QUEUE_URL;
const awsRegion = process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION;
const resolvedRegion = awsRegion || 'us-east-1';
if (queueUrl && !awsRegion) {
  console.warn('AWS region not provided. Defaulting SQS client to us-east-1.');
}
const sqsClient = queueUrl
  ? new SQSClient({ region: resolvedRegion })
  : null;

const smtpConfigured = Boolean(
  process.env.SMTP_HOST &&
  process.env.SMTP_PORT &&
  process.env.SMTP_USER &&
  process.env.SMTP_PASS
);

const transporter = smtpConfigured
  ? nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT),
      secure: false,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    })
  : null;

const sendToQueue = async (message: ReservationNotificationMessage): Promise<boolean> => {
  if (!sqsClient || !queueUrl) return false;

  try {
    await sqsClient.send(
      new SendMessageCommand({
        QueueUrl: queueUrl,
        MessageBody: JSON.stringify(message),
        MessageAttributes: {
          EventType: {
            DataType: 'String',
            StringValue: message.type,
          },
        },
      })
    );
    return true;
  } catch (error) {
    console.error('Failed to enqueue notification message', error);
    return false;
  }
};

export const sendMail = async (
  to: string,
  subject: string,
  text: string,
  attachments?: { filename: string; content: string; contentType: string }[],
  icsContent?: string,
  html?: string
) => {
  if (!transporter) {
    console.warn('SMTP transport not configured; skipping direct email send');
    return;
  }

  await transporter.sendMail({
    from: process.env.SMTP_FROM || `no-reply@${(process.env.FRONTEND_URL || '').replace(/https?:\/\//, '')}`,
    to,
    subject,
    text,
    html,
    attachments,
    alternatives: icsContent
      ? [
          {
            contentType: 'text/calendar; method=REQUEST; charset=UTF-8',
            content: icsContent,
          },
        ]
      : undefined,
  });
};

export const sendReservationConfirmationEmail = async (
  email: string,
  restaurantName: string,
  guests: number,
  date: number
) => {
  const eventDate = new Date(date);
  const formattedDate = eventDate.toLocaleString('es-ES', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Montevideo',
  });

  const start = eventDate.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  const endDate = new Date(eventDate.getTime() + (1 * 60 + 15) * 60 * 1000);
  const end = endDate.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';

  const googleCalendarUrl = `https://www.google.com/calendar/render?action=TEMPLATE&text=Reserva+${encodeURIComponent(
    restaurantName
  )}&dates=${start}/${end}&details=Reserva+para+${guests}+personas+en+${encodeURIComponent(
    restaurantName
  )}&location=${encodeURIComponent(restaurantName)}&sf=true&output=xml`;

  const html = `
    <p>Tu reserva en <b>${restaurantName}</b> para <b>${guests}</b> personas el <b>${formattedDate}hs</b> ha sido confirmada.</p>
    <a href="${googleCalendarUrl}" target="_blank" style="
      display: inline-block;
      padding: 12px 24px;
      background-color: #ff3c5c;
      color: #fff;
      border-radius: 4px;
      text-decoration: none;
      font-weight: bold;
      font-size: 16px;
      margin-top: 16px;
    ">Añadir a Google Calendar</a>
    <p>También se adjunta una invitación para otros calendarios.</p>
  `;

  const icsContent = await generateReservationICS({
    restaurant: restaurantName,
    date: eventDate,
    guests,
  });

  const text = `Tu reserva en ${restaurantName} para ${guests} personas el ${formattedDate}hs ha sido confirmada.`;

  const queued = await sendToQueue({
    type: 'RESERVATION_CONFIRMED',
    payload: {
      to: email,
      subject: 'Confirmación de reserva',
      text,
      html,
      metadata: {
        restaurantName,
        guests,
        reservationTimestamp: eventDate.getTime(),
        googleCalendarUrl,
      },
      attachments: [
        {
          filename: `Reserva-${restaurantName}.ics`,
          contentType: 'text/calendar; method=REQUEST; charset=UTF-8',
          contentBase64: Buffer.from(icsContent).toString('base64'),
        },
      ],
    },
  });

  if (!queued) {
    await sendMail(
      email,
      'Confirmación de reserva',
      text,
      [
        {
          filename: `Reserva-${restaurantName}.ics`,
          content: icsContent,
          contentType: 'text/calendar; method=REQUEST; charset=UTF-8',
        },
      ],
      icsContent,
      html
    );
  }
};

export const sendReservationCancellationEmail = async (
  email: string,
  restaurantName: string,
  guests: number,
  date: number
) => {
  const formattedDate = new Date(date).toLocaleString('es-ES', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Montevideo',
  });

  const text = `Tu reserva en ${restaurantName} para ${guests} personas el ${formattedDate}hs ha sido cancelada.`;

  const queued = await sendToQueue({
    type: 'RESERVATION_CANCELLED',
    payload: {
      to: email,
      subject: 'Cancelación de reserva',
      text,
      metadata: {
        restaurantName,
        guests,
        reservationTimestamp: new Date(date).getTime(),
      },
    },
  });

  if (!queued) {
    await sendMail(email, 'Cancelación de reserva', text);
  }
};
