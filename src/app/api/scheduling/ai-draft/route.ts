import { NextResponse } from 'next/server';
import { requireRole, toErrorResponse } from '@/lib/auth/account';

export async function POST(request: Request) {
  try {
    await requireRole('admin');
    const { prompt = '' } = await request.json().catch(() => ({}));
    const text = String(prompt).trim();
    if (text.length < 10)
      return NextResponse.json(
        {
          error: 'Descreva pelo menos o tipo de negócio e como deseja atender.',
        },
        { status: 400 }
      );
    const money = text
      .match(/(?:r\$|R\$)\s?([\d.,]+)/)?.[1]
      ?.replace('.', '')
      .replace(',', '.');
    const duration = text.match(/(\d+)\s*(?:min|minuto|minutos)/i)?.[1];
    const names = text.match(
      /(?:profissionais?|equipe|com)\s*:?\s*([^.;]+)/i
    )?.[1];
    const service = text.match(
      /(?:serviços?|atendimentos?|consultas?)\s*:?\s*([^.;]+)/i
    )?.[1];
    const start = text.match(/(?:das|de)\s*(\d{1,2})(?::(\d{2}))?/i);
    const end = text.match(/(?:às|a|até)\s*(\d{1,2})(?::(\d{2}))?/i);
    const weekdays = /segunda|terça|terca|quarta|quinta|sexta/i.test(text)
      ? [1, 2, 3, 4, 5]
      : [1, 2, 3, 4, 5, 6];
    return NextResponse.json({
      draft: {
        services: [
          {
            name: (service || 'Atendimento').trim(),
            duration_minutes: Number(duration || 60),
            price: money ? Number(money) : null,
            buffer_minutes: 10,
          },
        ],
        staff: [
          {
            name: (names || 'Profissional principal').trim(),
            role: 'Atendimento',
          },
        ],
        availability: weekdays.map((weekday) => ({
          weekday,
          start_time: `${String(start?.[1] || 8).padStart(2, '0')}:${start?.[2] || '00'}`,
          end_time: `${String(end?.[1] || 18).padStart(2, '0')}:${end?.[2] || '00'}`,
          timezone: 'America/Sao_Paulo',
        })),
        explanation:
          'Rascunho gerado a partir do seu texto. Revise os dados antes de salvar.',
      },
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
