import Link from 'next/link';
import { ArrowLeft, PhoneCall } from 'lucide-react';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { buttonVariants } from '@/components/ui/button';

export default function CallsPage() {
  return (
    <div className="mx-auto flex min-h-[calc(100vh-8rem)] max-w-3xl items-center justify-center p-6">
      <Card className="w-full max-w-xl text-center">
        <CardHeader className="items-center">
          <div className="bg-primary/10 text-primary flex h-14 w-14 items-center justify-center rounded-2xl">
            <PhoneCall className="h-7 w-7" />
          </div>
          <CardTitle className="text-xl">Chamadas de voz</CardTitle>
          <CardDescription>
            O discador ainda está em preparação e será disponibilizado em uma
            próxima atualização do sistema.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Link
            href="/inbox"
            className={buttonVariants({
              variant: 'outline',
              className: 'gap-2',
            })}
          >
            <ArrowLeft className="h-4 w-4" />
            Voltar para o atendimento
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
