'use client';

import { useEffect, useState } from 'react';
import { UserPlus } from 'lucide-react';
import { Membro } from '@/types';
import { ModalShell } from '@/components/app/modal-shell';
import { InputField } from '@/components/app/form-field';
import { PromoteVisitanteResponse } from '@/hooks/use-membros';

interface CreateMembroUserModalProps {
  isOpen: boolean;
  onClose: () => void;
  membro: Membro | null;
  onSubmit: (
    id: string,
    data: { email?: string; whatsapp?: string },
  ) => Promise<PromoteVisitanteResponse>;
  onSuccess: (res: PromoteVisitanteResponse) => void;
}

export function CreateMembroUserModal({
  isOpen,
  onClose,
  membro,
  onSubmit,
  onSuccess,
}: CreateMembroUserModalProps) {
  const [email, setEmail] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && membro) {
      setEmail(membro.email ?? '');
      setWhatsapp(membro.whatsapp ?? '');
      setError(null);
      setSaving(false);
    }
  }, [isOpen, membro]);

  if (!isOpen || !membro) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!membro) return;

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError('Informe um e-mail válido para criar o acesso do membro.');
      return;
    }

    setSaving(true);
    setError(null);

    try {
      const res = await onSubmit(membro.id, {
        email: trimmedEmail,
        whatsapp: whatsapp.trim() || undefined,
      });
      onSuccess(res);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível criar o usuário para o membro.',
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      title="Criar Usuário para Membro"
      icon={<UserPlus className="w-5 h-5" />}
    >
      <form onSubmit={handleSubmit} className="p-6 space-y-4">
        <p className="text-sm text-gray-500">
          Gerar acesso ao portal para{' '}
          <strong className="text-gray-700">{membro.nome}</strong>
        </p>

        {error && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
            {error}
          </div>
        )}

        <InputField
          label="E-mail de acesso"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="membro@exemplo.com"
          required
        />

        <InputField
          label="WhatsApp / Telefone de login"
          type="text"
          value={whatsapp}
          onChange={(e) => setWhatsapp(e.target.value)}
          placeholder="(11) 99999-9999"
        />

        <p className="text-xs text-gray-500">
          Um usuário pendente será criado e vinculado a este membro, gerando um
          link de ativação válido por 72 horas.
        </p>

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-xl transition-colors disabled:opacity-60"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition-colors disabled:opacity-60"
          >
            {saving ? 'Criando...' : 'Criar Usuário'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}
