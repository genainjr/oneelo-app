'use client';

import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { PageHeader } from '@/components/app/page-header';
import { SkeletonList } from '@/components/app/skeleton';
import { EmptyState } from '@/components/app/empty-state';
import { InputField, PasswordField, SelectField } from '@/components/app/form-field';
import { CompletarCadastroModal, isCadastroIncompleto } from '@/components/app/completar-cadastro-modal';
import { InternationalPhoneInput } from '@/components/app/international-phone-input';
import { InfoItem } from '@/components/app/info-item';
import { StatusBadge } from '@/components/app/status-badge';
import { ImageUploadPanel } from '@/components/app/image-upload-panel';
import { ProfileNotificationSettings } from '@/components/app/profile-notification-settings';
import { CarteirinhaModal } from '@/components/app/carteirinha-modal';
import { ConfirmDialog } from '@/components/app/confirm-dialog';
import { PlanUpgradeGate } from '@/components/app/plan-upgrade-gate';
import { Lock } from 'lucide-react';
import { api } from '@/lib/api';
import { buildImageFormData, IMAGE_UPLOAD_ACCEPT, validateImageFile } from '@/lib/image-upload';
import { formatDate, formatPhone, MINISTRY_ROLE_LABEL, ROLE_LABEL, STATUS_MEMBRO_COLOR, STATUS_MEMBRO_LABEL } from '@/lib/utils';
import { AuthUser, ConnectedAuthProvider, Membro } from '@/types';
import { useAuthUser } from '@/contexts/auth-user-context';

const AUTH_PROVIDER_LABEL: Record<ConnectedAuthProvider['provider'], string> = {
  GOOGLE: 'Google',
  APPLE: 'Apple',
};

type ProfileFormState = {
  nome: string;
  email: string;
  nomeExibicao: string;
  whatsapp: string;
  cpf: string;
  rg: string;
  dataNascimento: string;
  dataBatismo: string;
  estadoCivil: string;
  sexo: string;
};

function buildProfileForm(user: AuthUser): ProfileFormState {
  return {
    nome: user.nome ?? '',
    email: user.email ?? user.membro?.email ?? '',
    nomeExibicao: user.membro?.nomeExibicao ?? '',
    whatsapp: user.membro?.whatsapp ?? '',
    cpf: user.membro?.cpf ?? '',
    rg: user.membro?.rg ?? '',
    dataNascimento: user.membro?.dataNascimento ? user.membro.dataNascimento.split('T')[0] : '',
    dataBatismo: user.membro?.dataBatismo ? user.membro.dataBatismo.split('T')[0] : '',
    estadoCivil: user.membro?.estadoCivil ?? '',
    sexo: user.membro?.sexo ?? '',
  };
}

export default function MeuPerfilPage() {
  const { user: contextUser, loadingUser, refreshUser, setUser: setLayoutUser } = useAuthUser();
  const [user, setUser] = useState<AuthUser | null>(contextUser);
  const [loading, setLoading] = useState(!contextUser);
  const [error, setError] = useState('');
  const [profileForm, setProfileForm] = useState<ProfileFormState>(() =>
    contextUser
      ? buildProfileForm(contextUser)
      : {
          nome: '',
          email: '',
          nomeExibicao: '',
          whatsapp: '',
          cpf: '',
          rg: '',
          dataNascimento: '',
          dataBatismo: '',
          estadoCivil: '',
          sexo: '',
        },
  );
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [profileSuccess, setProfileSuccess] = useState('');
  const [photoLoading, setPhotoLoading] = useState(false);
  const [photoRemoving, setPhotoRemoving] = useState(false);
  const [photoError, setPhotoError] = useState('');
  const [photoSuccess, setPhotoSuccess] = useState('');
  const [senhaAtual, setSenhaAtual] = useState('');
  const [novaSenha, setNovaSenha] = useState('');
  const [confirmarSenha, setConfirmarSenha] = useState('');
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [passwordSuccess, setPasswordSuccess] = useState('');
  const [loginPhone, setLoginPhone] = useState('');
  const [loginPhonePassword, setLoginPhonePassword] = useState('');
  const [loginPhoneLoading, setLoginPhoneLoading] = useState(false);
  const [loginPhoneError, setLoginPhoneError] = useState('');
  const [loginPhoneSuccess, setLoginPhoneSuccess] = useState('');
  const [authProviders, setAuthProviders] = useState<ConnectedAuthProvider[]>([]);
  const [authProvidersLoading, setAuthProvidersLoading] = useState(false);
  const [authProviderError, setAuthProviderError] = useState('');
  const [authProviderSuccess, setAuthProviderSuccess] = useState('');
  const [unlinkingProvider, setUnlinkingProvider] = useState<ConnectedAuthProvider['provider'] | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const [carteirinhaOpen, setCarteirinhaOpen] = useState(false);
  const [completarCadastroOpen, setCompletarCadastroOpen] = useState(false);
  const [carteirinhaPendingOpen, setCarteirinhaPendingOpen] = useState(false);
  const [cardUpgradeModalOpen, setCardUpgradeModalOpen] = useState(false);
  const canMemberCardIndividual =
    user?.tenant?.planCapabilities?.memberCardIndividual ?? true;
  const isAdmin = user?.role === 'ADMIN';

  function handleAbrirCarteirinha() {
    if (!canMemberCardIndividual) {
      if (isAdmin) {
        setCardUpgradeModalOpen(true);
      }
      return;
    }
    if (isCadastroIncompleto(user?.membro)) {
      setCarteirinhaPendingOpen(true);
      setCompletarCadastroOpen(true);
    } else {
      setCarteirinhaOpen(true);
    }
  }
  const hasPassword = user?.hasPassword !== false;

  useEffect(() => {
    if (contextUser) {
      setUser(contextUser);
      setProfileForm(buildProfileForm(contextUser));
      setLoginPhone(contextUser.telefoneLogin ?? '');
      setLoading(false);
      return;
    }
    if (loadingUser) {
      return;
    }
    refreshUser()
      .then((data) => {
        if (data) {
          setUser(data);
          setProfileForm(buildProfileForm(data));
          setLoginPhone(data.telefoneLogin ?? '');
        }
      })
      .catch(() => setError('Nao foi possivel carregar seu perfil.'))
      .finally(() => setLoading(false));
  }, [contextUser, loadingUser, refreshUser]);

  function handleProfileFieldChange(field: keyof ProfileFormState, value: string) {
    setProfileForm((current) => ({
      ...current,
      [field]: value,
    }));
  }

  function handleResetProfileForm() {
    if (!user) return;
    setProfileError('');
    setProfileSuccess('');
    setProfileForm(buildProfileForm(user));
  }

  async function handleUpdateProfile(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!user) return;

    setProfileError('');
    setProfileSuccess('');

    const nome = profileForm.nome.trim();

    if (!nome) {
      setProfileError('Nome completo e obrigatorio.');
      return;
    }

    const email = profileForm.email.trim();
    if (!email) {
      setProfileError('E-mail é obrigatório.');
      return;
    }

    const rawCpf = profileForm.cpf.replace(/\D/g, '');
    if (rawCpf && rawCpf.length !== 11) {
      setProfileError('CPF inválido. Certifique-se de digitar os 11 dígitos.');
      return;
    }

    const payload = user.membro
      ? {
          nome,
          email,
          nomeExibicao: profileForm.nomeExibicao.trim() || null,
          whatsapp: profileForm.whatsapp.trim() || null,
          cpf: rawCpf ? profileForm.cpf.trim() : null,
          rg: profileForm.rg.trim() || null,
          dataNascimento: profileForm.dataNascimento ? new Date(profileForm.dataNascimento).toISOString() : null,
          dataBatismo: profileForm.dataBatismo ? new Date(profileForm.dataBatismo).toISOString() : null,
          estadoCivil: profileForm.estadoCivil || null,
          sexo: profileForm.sexo || null,
        }
      : { nome, email };

    setProfileLoading(true);
    try {
      const updated = await api.patch<AuthUser>('/api/auth/me/profile', payload);
      setUser(updated);
      setLayoutUser(updated);
      setProfileForm(buildProfileForm(updated));
      setProfileSuccess('Dados pessoais atualizados com sucesso.');
    } catch (err: any) {
      setProfileError(err?.message || 'Nao foi possivel atualizar seus dados pessoais.');
    } finally {
      setProfileLoading(false);
    }
  }

  useEffect(() => {
    if (!user) return;

    setAuthProvidersLoading(true);
    setAuthProviderError('');

    api.get<ConnectedAuthProvider[]>('/api/auth/me/auth-providers')
      .then((data) => setAuthProviders(Array.isArray(data) ? data : []))
      .catch((err: any) => {
        setAuthProviderError(err?.message || 'Nao foi possivel carregar os provedores conectados.');
      })
      .finally(() => setAuthProvidersLoading(false));
  }, [user]);

  async function handleChangePassword(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPasswordError('');
    setPasswordSuccess('');

    if ((hasPassword && !senhaAtual.trim()) || !novaSenha.trim() || !confirmarSenha.trim()) {
      setPasswordError('Preencha todos os campos de senha.');
      return;
    }

    if (novaSenha.length < 6) {
      setPasswordError('A nova senha deve ter pelo menos 6 caracteres.');
      return;
    }

    if (novaSenha !== confirmarSenha) {
      setPasswordError('A confirmacao nao confere com a nova senha.');
      return;
    }

    setPasswordLoading(true);
    try {
      const result = await api.patch<{ message: string; hasPassword: true }>(
        '/api/auth/me/password',
        hasPassword ? { senhaAtual, novaSenha } : { novaSenha },
      );
      setSenhaAtual('');
      setNovaSenha('');
      setConfirmarSenha('');
      setUser((current) => current ? { ...current, hasPassword: true } : current);
      setLayoutUser((current) => current ? { ...current, hasPassword: true } : current);
      setPasswordSuccess(result.message);
    } catch (err: any) {
      setPasswordError(err?.message || `Não foi possível ${hasPassword ? 'alterar' : 'criar'} a senha.`);
    } finally {
      setPasswordLoading(false);
    }
  }

  async function handleUpdateLoginPhone(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoginPhoneError('');
    setLoginPhoneSuccess('');

    if (!hasPassword) {
      setLoginPhoneError('Crie uma senha antes de cadastrar um telefone de login.');
      return;
    }
    if (!loginPhonePassword.trim()) {
      setLoginPhoneError('Informe sua senha atual para confirmar a alteracao.');
      return;
    }

    setLoginPhoneLoading(true);
    try {
      const result = await api.patch<{ message: string; telefoneLogin: string | null }>(
        '/api/auth/me/login-phone',
        {
          senhaAtual: loginPhonePassword,
          telefoneLogin: loginPhone.trim() || null,
        },
      );
      setLoginPhone(result.telefoneLogin ?? '');
      setLoginPhonePassword('');
      setUser((current) =>
        current ? { ...current, telefoneLogin: result.telefoneLogin } : current,
      );
      setLayoutUser((current) =>
        current ? { ...current, telefoneLogin: result.telefoneLogin } : current,
      );
      setLoginPhoneSuccess(result.message);
    } catch (err: any) {
      setLoginPhoneError(err?.message || 'Nao foi possivel atualizar o telefone de login.');
    } finally {
      setLoginPhoneLoading(false);
    }
  }

  const [pendingUnlinkProvider, setPendingUnlinkProvider] = useState<ConnectedAuthProvider['provider'] | null>(null);

  function handleUnlinkProvider(provider: ConnectedAuthProvider['provider']) {
    setPendingUnlinkProvider(provider);
  }

  async function confirmUnlinkProvider() {
    if (!pendingUnlinkProvider) return;
    const provider = pendingUnlinkProvider;
    const label = AUTH_PROVIDER_LABEL[provider] || provider;

    setAuthProviderError('');
    setAuthProviderSuccess('');
    setUnlinkingProvider(provider);

    try {
      await api.delete(`/api/auth/me/auth-providers/${provider}`);
      setAuthProviders((current) => current.filter((item) => item.provider !== provider));
      setAuthProviderSuccess(`Conta ${label} desvinculada com sucesso.`);
      setPendingUnlinkProvider(null);
    } catch (err: any) {
      setAuthProviderError(err?.message || `Nao foi possivel desvincular a conta ${label}.`);
    } finally {
      setUnlinkingProvider(null);
    }
  }

  function openPhotoPicker() {
    photoInputRef.current?.click();
  }

  async function handlePhotoSelected(file: File | undefined) {
    if (!user?.membro || !file) return;

    setPhotoError('');
    setPhotoSuccess('');

    const validationError = validateImageFile(file);
    if (validationError) {
      setPhotoError(validationError);
      return;
    }

    setPhotoLoading(true);
    try {
      const updated = await api.post<AuthUser['membro']>(`/api/auth/me/photo`, buildImageFormData(file));
      const nextUser: AuthUser = {
        ...user,
        membro: updated ?? user.membro,
      };
      setUser(nextUser);
      setLayoutUser(nextUser);
      setPhotoSuccess('Foto atualizada com sucesso.');
    } catch (err: any) {
      setPhotoError(err?.message || 'Nao foi possivel atualizar a foto.');
    } finally {
      setPhotoLoading(false);
      if (photoInputRef.current) {
        photoInputRef.current.value = '';
      }
    }
  }

  async function handleRemovePhoto() {
    if (!user?.membro) return;

    setPhotoError('');
    setPhotoSuccess('');
    setPhotoRemoving(true);
    try {
      await api.delete(`/api/auth/me/photo`);
      const nextUser: AuthUser = {
        ...user,
        membro: {
          ...user.membro,
          fotoUrl: null,
          fotoKey: null,
        },
      };
      setUser(nextUser);
      setLayoutUser(nextUser);
      setPhotoSuccess('Foto removida com sucesso.');
    } catch (err: any) {
      setPhotoError(err?.message || 'Nao foi possivel remover a foto.');
    } finally {
      setPhotoRemoving(false);
    }
  }

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <PageHeader
        title="Meu Perfil"
        description="Consulte seus dados de acesso, cadastro e participacao em ministerios."
      />

      {loading ? (
        <SkeletonList count={2} className="h-40 rounded-2xl" gap="space-y-4" />
      ) : error ? (
        <EmptyState title="Erro ao carregar perfil" description={error} />
      ) : user ? (
        <div className="space-y-5">
          <section className="rounded-2xl border border-gray-100 bg-white p-5 shadow-xs">
            <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold uppercase tracking-wide text-accent-ink">Dados da conta</p>
                <h2 className="mt-1 text-lg font-bold text-gray-900">{user.nome}</h2>
                <p className="text-sm text-gray-500">{user.email}</p>
              </div>

              {user.membro && (
                <div className="w-full lg:w-[calc((100%_-_0.75rem)/2)] lg:max-w-none lg:shrink-0">
                  <input
                    ref={photoInputRef}
                    type="file"
                    accept={IMAGE_UPLOAD_ACCEPT}
                    className="hidden"
                    onChange={(event) => handlePhotoSelected(event.target.files?.[0])}
                  />
                  <ImageUploadPanel
                    title="Foto do membro"
                    description="A imagem usada nas telas e impressoes do sistema sera a foto deste cadastro."
                    imageUrl={user.membro.fotoUrl}
                    fallbackName={user.membro.nome || user.nome}
                    alt={user.membro.nome}
                    uploading={photoLoading}
                    removing={photoRemoving}
                    removeDisabled={!user.membro.fotoUrl}
                    onUploadClick={openPhotoPicker}
                    onRemoveClick={handleRemovePhoto}
                  />
                </div>
              )}
            </div>

            {photoError && (
              <p className="mt-4 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
                {photoError}
              </p>
            )}
            {photoSuccess && (
              <p className="mt-4 rounded-xl border border-emerald-100 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">
                {photoSuccess}
              </p>
            )}

            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <InfoItem label="Perfil de acesso" value={ROLE_LABEL[user.role]} />
              <InfoItem label="Igreja" value={user.tenant?.nome || '-'} />
              <InfoItem label="Plano" value={user.tenant?.plano || '-'} />
              <InfoItem label="Criado em" value={formatDate(user.createdAt, 'dd/MM/yyyy')} />
            </div>
          </section>

          <section className="rounded-2xl border border-gray-100 bg-white p-5 shadow-xs">
              <div>
                <h2 className="text-base font-bold text-gray-900">Telefone de login</h2>
                <p className="text-sm text-gray-500">
                  Selecione o país e informe o número local. Esta credencial é separada do WhatsApp do cadastro de membro.
                </p>
              </div>

              {!hasPassword && (
                <p className="mt-4 rounded-xl border border-amber-100 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800">
                  Crie uma senha na secao de seguranca antes de cadastrar um telefone de login.
                </p>
              )}

              <form onSubmit={handleUpdateLoginPhone} className="mt-5 space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <InternationalPhoneInput
                    id="login-phone"
                    label="Telefone de login"
                    optionalLabel="Deixe vazio para remover"
                    countryLabel="País do telefone de login"
                    value={loginPhone}
                    onChange={setLoginPhone}
                    disabled={!hasPassword}
                  />
                  <PasswordField
                    id="login-phone-password"
                    label="Senha atual"
                    value={loginPhonePassword}
                    onChange={(event) => setLoginPhonePassword(event.target.value)}
                    autoComplete="current-password"
                    disabled={!hasPassword}
                  />
                </div>

                {loginPhoneError && (
                  <p className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
                    {loginPhoneError}
                  </p>
                )}
                {loginPhoneSuccess && (
                  <p className="rounded-xl border border-emerald-100 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">
                    {loginPhoneSuccess}
                  </p>
                )}

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={!hasPassword || loginPhoneLoading}
                    className="inline-flex items-center justify-center rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-brand-foreground shadow-sm transition-all hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {loginPhoneLoading ? 'Salvando...' : 'Salvar telefone de login'}
                  </button>
                </div>
              </form>
          </section>

          <section className="rounded-2xl border border-gray-100 bg-white p-5 shadow-xs">
            <div>
              <h2 className="text-base font-bold text-gray-900">Dados pessoais</h2>
              <p className="text-sm text-gray-500">
                Atualize as informacoes usadas para identificacao no sistema e nas impressoes.
              </p>
            </div>

            {!user.membro && (
              <p className="mt-4 rounded-xl border border-amber-100 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800">
                Seu usuario ainda nao possui membro vinculado. Por enquanto, somente o nome completo e o e-mail podem ser alterados aqui.
              </p>
            )}

            <form onSubmit={handleUpdateProfile} className="mt-5 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <InputField
                  id="profile-nome"
                  label="Nome completo"
                  required
                  value={profileForm.nome}
                  onChange={(event) => handleProfileFieldChange('nome', event.target.value)}
                  autoComplete="name"
                />
                <InputField
                  id="profile-email"
                  label="E-mail"
                  type="email"
                  required
                  value={profileForm.email}
                  onChange={(event) => handleProfileFieldChange('email', event.target.value)}
                  autoComplete="email"
                />
                <InputField
                  id="profile-nome-exibicao"
                  label="Nome de impressao"
                  optionalLabel={user.membro ? 'Opcional' : 'Requer membro vinculado'}
                  value={profileForm.nomeExibicao}
                  onChange={(event) => handleProfileFieldChange('nomeExibicao', event.target.value)}
                  disabled={!user.membro}
                />
                <InputField
                  id="profile-whatsapp"
                  label="Telefone"
                  optionalLabel={user.membro ? 'Opcional' : 'Requer membro vinculado'}
                  value={profileForm.whatsapp}
                  onChange={(event) => handleProfileFieldChange('whatsapp', event.target.value)}
                  autoComplete="tel"
                  disabled={!user.membro}
                />
                {user.membro && (
                  <>
                    <InputField
                      id="profile-cpf"
                      label="CPF"
                      placeholder="000.000.000-00"
                      value={profileForm.cpf}
                      onChange={(event) => {
                        const raw = event.target.value.replace(/\D/g, '').slice(0, 11);
                        let formatted = raw;
                        if (raw.length > 9) {
                          formatted = `${raw.slice(0, 3)}.${raw.slice(3, 6)}.${raw.slice(6, 9)}-${raw.slice(9)}`;
                        } else if (raw.length > 6) {
                          formatted = `${raw.slice(0, 3)}.${raw.slice(3, 6)}.${raw.slice(6)}`;
                        } else if (raw.length > 3) {
                          formatted = `${raw.slice(0, 3)}.${raw.slice(3)}`;
                        }
                        handleProfileFieldChange('cpf', formatted);
                      }}
                      autoComplete="off"
                    />
                    <InputField
                      id="profile-rg"
                      label="RG"
                      optionalLabel="Opcional"
                      value={profileForm.rg}
                      onChange={(event) => handleProfileFieldChange('rg', event.target.value)}
                    />
                    <InputField
                      id="profile-nascimento"
                      label="Data de nascimento"
                      type="date"
                      value={profileForm.dataNascimento}
                      onChange={(event) => handleProfileFieldChange('dataNascimento', event.target.value)}
                    />
                    <InputField
                      id="profile-batismo"
                      label="Data de batismo"
                      type="date"
                      optionalLabel="Opcional"
                      value={profileForm.dataBatismo}
                      onChange={(event) => handleProfileFieldChange('dataBatismo', event.target.value)}
                    />
                    <SelectField
                      id="profile-estado-civil"
                      label="Estado civil"
                      value={profileForm.estadoCivil}
                      onChange={(event) => handleProfileFieldChange('estadoCivil', event.target.value)}
                    >
                      <option value="">Selecione...</option>
                      <option value="SOLTEIRO">Solteiro(a)</option>
                      <option value="CASADO">Casado(a)</option>
                      <option value="DIVORCIADO">Divorciado(a)</option>
                      <option value="VIUVO">Viúvo(a)</option>
                      <option value="UNIAO_ESTAVEL">União Estável</option>
                    </SelectField>
                    <SelectField
                      id="profile-sexo"
                      label="Sexo"
                      value={profileForm.sexo}
                      onChange={(event) => handleProfileFieldChange('sexo', event.target.value)}
                    >
                      <option value="">Selecione...</option>
                      <option value="MASCULINO">Masculino</option>
                      <option value="FEMININO">Feminino</option>
                    </SelectField>
                  </>
                )}
              </div>

              {profileError && (
                <p className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
                  {profileError}
                </p>
              )}
              {profileSuccess && (
                <p className="rounded-xl border border-emerald-100 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">
                  {profileSuccess}
                </p>
              )}

              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={handleResetProfileForm}
                  disabled={profileLoading}
                  className="inline-flex items-center justify-center rounded-xl border border-gray-200 bg-white px-4 py-2 text-sm font-semibold text-gray-600 shadow-sm transition-all hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  Descartar alteracoes
                </button>
                <button
                  type="submit"
                  disabled={profileLoading}
                  className="inline-flex items-center justify-center rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-brand-foreground shadow-sm transition-all hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {profileLoading ? 'Salvando...' : 'Salvar dados'}
                </button>
              </div>
            </form>
          </section>

          <section className="rounded-2xl border border-gray-100 bg-white p-5 shadow-xs">
            <div>
              <h2 className="text-base font-bold text-gray-900">Segurança</h2>
              <p className="text-sm text-gray-500">
                {hasPassword
                  ? 'Altere sua senha de acesso informando a senha atual.'
                  : 'Crie uma senha para também entrar no One Elo usando e-mail e senha.'}
              </p>
            </div>

            <form onSubmit={handleChangePassword} className="mt-5 space-y-4">
              <div className={`grid gap-4 ${hasPassword ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
                {hasPassword && (
                  <PasswordField
                    id="senha-atual"
                    label="Senha atual"
                    value={senhaAtual}
                    autoComplete="current-password"
                    onChange={(e) => setSenhaAtual(e.target.value)}
                  />
                )}
                <PasswordField
                  id="nova-senha"
                  label="Nova senha"
                  value={novaSenha}
                  autoComplete="new-password"
                  onChange={(e) => setNovaSenha(e.target.value)}
                />
                <PasswordField
                  id="confirmar-senha"
                  label="Confirmar nova senha"
                  value={confirmarSenha}
                  autoComplete="new-password"
                  onChange={(e) => setConfirmarSenha(e.target.value)}
                />
              </div>

              {passwordError && (
                <p className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
                  {passwordError}
                </p>
              )}
              {passwordSuccess && (
                <p className="rounded-xl border border-emerald-100 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">
                  {passwordSuccess}
                </p>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={passwordLoading}
                  className="inline-flex items-center justify-center rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-brand-foreground shadow-sm transition-all hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {passwordLoading ? 'Salvando...' : hasPassword ? 'Alterar senha' : 'Criar senha'}
                </button>
              </div>
            </form>
          </section>

          <section className="rounded-2xl border border-gray-100 bg-white p-5 shadow-xs">
            <div>
              <h2 className="text-base font-bold text-gray-900">Login conectado</h2>
              <p className="text-sm text-gray-500">
                Gerencie as contas externas que podem ser usadas para entrar no One Elo.
              </p>
            </div>

            {authProviderError && (
              <p className="mt-4 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
                {authProviderError}
              </p>
            )}
            {authProviderSuccess && (
              <p className="mt-4 rounded-xl border border-emerald-100 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">
                {authProviderSuccess}
              </p>
            )}

            <div className="mt-5">
              {authProvidersLoading ? (
                <SkeletonList count={1} className="h-20 rounded-2xl" />
              ) : authProviders.length ? (
                <div className="space-y-3">
                  {authProviders.map((provider) => {
                    const label = AUTH_PROVIDER_LABEL[provider.provider] || provider.provider;
                    const unlinking = unlinkingProvider === provider.provider;

                    return (
                      <div
                        key={provider.provider}
                        className="flex flex-col gap-4 rounded-2xl border border-gray-100 bg-gray-50 p-4 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          {provider.avatarUrl ? (
                            <img
                              src={provider.avatarUrl}
                              alt={provider.displayName || provider.email || label}
                              className="h-11 w-11 rounded-full object-cover"
                            />
                          ) : (
                            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-sm font-bold text-accent-ink ring-1 ring-gray-200">
                              {label.slice(0, 1)}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-sm font-bold text-gray-900">{label}</p>
                              {provider.emailVerified && (
                                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                                  E-mail verificado
                                </span>
                              )}
                            </div>
                            <p className="truncate text-sm text-gray-500">
                              {provider.email || 'E-mail nao informado pelo provedor'}
                            </p>
                            <p className="text-xs text-gray-400">
                              Vinculado em {formatDate(provider.linkedAt, 'dd/MM/yyyy')}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleUnlinkProvider(provider.provider)}
                          disabled={!provider.canUnlink || unlinking}
                          className="inline-flex items-center justify-center rounded-xl border border-red-100 bg-white px-3 py-2 text-sm font-semibold text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                          title={!provider.canUnlink ? 'Este provedor nao pode ser removido porque voce ficaria sem forma valida de acesso.' : undefined}
                        >
                          {unlinking ? 'Removendo...' : 'Desvincular'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-gray-200 bg-gray-50 px-4 py-5">
                  <p className="text-sm font-semibold text-gray-700">Nenhuma conta externa conectada.</p>
                  <p className="mt-1 text-sm text-gray-500">
                    Para conectar uma conta externa, saia do sistema e use uma opcao de login social na tela de login.
                  </p>
                </div>
              )}
            </div>
          </section>

          <ProfileNotificationSettings />

          {user.membro ? (
            <section className="rounded-2xl border border-gray-100 bg-white p-5 shadow-xs">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <h2 className="text-base font-bold text-gray-900">Cadastro de membro</h2>
                  <p className="text-sm text-gray-500">Dados vinculados ao seu usuario.</p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge
                    label={STATUS_MEMBRO_LABEL[user.membro.status]}
                    className={`rounded-lg px-2.5 py-1 font-bold ${STATUS_MEMBRO_COLOR[user.membro.status]}`}
                  />
                  {(canMemberCardIndividual || isAdmin) && (
                    <button
                      type="button"
                      onClick={handleAbrirCarteirinha}
                      className="relative inline-flex items-center gap-1.5 rounded-xl border border-accent-soft-border bg-accent-soft px-3 py-1.5 text-xs font-bold text-accent-ink shadow-2xs transition-all hover:bg-accent-soft-hover"
                    >
                      {canMemberCardIndividual ? (
                        <svg className="h-4 w-4 text-accent-ink" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M10 6H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V8a2 2 0 00-2-2h-5m-4 0V5a2 2 0 114 0v1m-4 0a2 2 0 104 0m-5 8a2 2 0 100-4 2 2 0 000 4zm0 0c1.306 0 2.417.835 2.83 2M9 14a3.001 3.001 0 00-2.83 2M15 11h3m-3 4h2" />
                        </svg>
                      ) : (
                        <Lock className="h-3.5 w-3.5 text-slate-500" />
                      )}
                      <span>Minha Carteirinha Digital</span>
                      {canMemberCardIndividual && isCadastroIncompleto(user.membro) && (
                        <span className="relative flex h-2 w-2 ml-0.5">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-accent-ring opacity-75" />
                          <span className="relative inline-flex rounded-full h-2 w-2 bg-accent-ink" />
                        </span>
                      )}
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                <InfoItem label="Nome" value={user.membro.nome} />
                <InfoItem label="Nome de impressao" value={user.membro.nomeExibicao || '-'} />
                <InfoItem label="Cargo" value={user.membro.cargo || '-'} />
                <InfoItem label="Matrícula" value={user.membro.matricula || '-'} />
                <InfoItem label="E-mail" value={user.membro.email || '-'} />
                <InfoItem label="WhatsApp" value={formatPhone(user.membro.whatsapp)} />
                <InfoItem label="Nascimento" value={formatDate(user.membro.dataNascimento, 'dd/MM/yyyy')} />
                <InfoItem label="Batismo" value={user.membro.dataBatismo ? formatDate(user.membro.dataBatismo, 'dd/MM/yyyy') : '-'} />
                <InfoItem label="Sexo" value={user.membro.sexo || '-'} />
                <InfoItem label="Estado Civil" value={user.membro.estadoCivil || '-'} />
                <InfoItem label="CPF" value={user.membro.cpf || '-'} />
                <InfoItem label="RG" value={user.membro.rg || '-'} />
              </div>

              <div className="mt-5">
                <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-gray-500">Ministerios</h3>
                {user.membro.ministerios?.length ? (
                  <div className="flex flex-wrap gap-2">
                    {user.membro.ministerios.map((item) => (
                      <span key={item.ministerio.id} className="rounded-xl border border-accent-soft-border bg-accent-soft px-3 py-2 text-xs font-semibold text-accent-ink">
                        {item.ministerio.nome} - {MINISTRY_ROLE_LABEL[item.role] || item.role}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-gray-500">Nenhum ministerio vinculado.</p>
                )}
              </div>
            </section>
          ) : (
            <EmptyState title="Sem membro vinculado" description="Seu usuario ainda nao esta vinculado a um cadastro de membro." />
          )}
        </div>
      ) : null}

      {user?.membro && (
        <>
          <CompletarCadastroModal
            isOpen={completarCadastroOpen}
            onClose={() => {
              setCompletarCadastroOpen(false);
              setCarteirinhaPendingOpen(false);
            }}
            onSuccess={() => {
              setCompletarCadastroOpen(false);
              if (carteirinhaPendingOpen) {
                setCarteirinhaPendingOpen(false);
                setCarteirinhaOpen(true);
              }
            }}
          />
          <CarteirinhaModal
            isOpen={carteirinhaOpen}
            onClose={() => setCarteirinhaOpen(false)}
            membro={user.membro as unknown as Membro}
            churchName={user.tenant?.nome}
            churchLogoUrl={user.tenant?.logoUrl}
            presidenteNome={user.tenant?.presidenteNome}
          />
          <PlanUpgradeGate
            variant="modal"
            open={cardUpgradeModalOpen}
            onClose={() => setCardUpgradeModalOpen(false)}
            feature="memberCardIndividual"
            currentPlan={user.tenant?.plano}
            tenantName={user.tenant?.nome}
          />
        </>
      )}

      <ConfirmDialog
        isOpen={!!pendingUnlinkProvider}
        title="Desvincular conta"
        description={
          pendingUnlinkProvider ? (
            <>
              Deseja desvincular sua conta{' '}
              <strong>{AUTH_PROVIDER_LABEL[pendingUnlinkProvider] || pendingUnlinkProvider}</strong>{' '}
              do One Elo?
            </>
          ) : (
            ''
          )
        }
        confirmLabel="Desvincular"
        variant="danger"
        loading={!!pendingUnlinkProvider && unlinkingProvider === pendingUnlinkProvider}
        onConfirm={() => void confirmUnlinkProvider()}
        onCancel={() => setPendingUnlinkProvider(null)}
      />
    </div>
  );
}
