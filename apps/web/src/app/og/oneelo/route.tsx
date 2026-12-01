import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { ImageResponse } from 'next/og';

export const runtime = 'nodejs';

const IMAGE_SIZE = {
  width: 1200,
  height: 630,
};

async function loadPublicAssetDataUri(
  filename: string,
  mimeType: string,
  requestUrl: string,
): Promise<string | null> {
  try {
    const filePath = path.join(process.cwd(), 'public', filename);
    const buf = await readFile(filePath);
    return `data:${mimeType};base64,${buf.toString('base64')}`;
  } catch {
    try {
      const res = await fetch(new URL(`/${filename}`, requestUrl), {
        signal: AbortSignal.timeout(3000),
      });
      if (!res.ok) return null;
      const buf = Buffer.from(await res.arrayBuffer());
      return `data:${mimeType};base64,${buf.toString('base64')}`;
    } catch {
      return null;
    }
  }
}

export async function GET(request: Request) {
  const logoDataUri = await loadPublicAssetDataUri(
    'logo.jpg',
    'image/jpeg',
    request.url,
  );

  const featurePills = [
    'Membros & Visitantes',
    'Escalas em PDF/PNG',
    'Financeiro + PIX 0%',
    'App PWA + Push',
    'Site da Comunidade',
  ];

  const kpiCards = [
    {
      label: 'Dízimos & Ofertas PIX',
      value: '0% de taxa',
      detail: 'Direto na conta da igreja',
      accent: '#38bdf8',
    },
    {
      label: 'Escalas & Agenda',
      value: 'PDF e PNG',
      detail: 'Artes prontas com sua logo',
      accent: '#60a5fa',
    },
    {
      label: 'Plano Gratuito',
      value: 'Até 50 membros',
      detail: 'Visitantes ilimitados · R$ 0',
      accent: '#34d399',
    },
  ];

  return new ImageResponse(
    (
      <div
        style={{
          width: '1200px',
          height: '630px',
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'stretch',
          justifyContent: 'space-between',
          background:
            'linear-gradient(135deg, #061333 0%, #0f2f73 54%, #1d4ed8 100%)',
          color: '#ffffff',
          padding: '54px 60px',
          position: 'relative',
          overflow: 'hidden',
          fontFamily: 'Inter, system-ui, sans-serif',
        }}
      >
        {/* Brilho decorativo superior direito */}
        <div
          style={{
            position: 'absolute',
            top: '-140px',
            right: '-90px',
            width: '500px',
            height: '500px',
            borderRadius: '9999px',
            background:
              'radial-gradient(circle, rgba(56, 189, 248, 0.28) 0%, rgba(29, 78, 216, 0) 70%)',
            display: 'flex',
          }}
        />

        {/* Coluna Esquerda: Marca + Headline + Pills */}
        <div
          style={{
            width: '670px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
          }}
        >
          {/* Topo: Logo + Badge */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'center',
              gap: '16px',
            }}
          >
            {logoDataUri ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={logoDataUri}
                alt="One Elo"
                width={64}
                height={64}
                style={{
                  width: '64px',
                  height: '64px',
                  borderRadius: '18px',
                  objectFit: 'cover',
                  border: '2px solid rgba(255, 255, 255, 0.24)',
                }}
              />
            ) : (
              <div
                style={{
                  width: '64px',
                  height: '64px',
                  borderRadius: '18px',
                  backgroundColor: '#2563eb',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '26px',
                  fontWeight: 800,
                }}
              >
                OE
              </div>
            )}

            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
              }}
            >
              <span
                style={{
                  fontSize: '30px',
                  fontWeight: 800,
                  letterSpacing: '-0.02em',
                  lineHeight: 1.1,
                }}
              >
                One Elo
              </span>
              <span
                style={{
                  fontSize: '15px',
                  fontWeight: 500,
                  color: '#bae6fd',
                  marginTop: '3px',
                }}
              >
                Gestão para Comunidades e Igrejas
              </span>
            </div>
          </div>

          {/* Centro: Headline principal */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              marginTop: '12px',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                alignSelf: 'flex-start',
                backgroundColor: 'rgba(56, 189, 248, 0.16)',
                border: '1px solid rgba(125, 211, 252, 0.35)',
                borderRadius: '9999px',
                padding: '7px 16px',
                fontSize: '15px',
                fontWeight: 700,
                color: '#e0f2fe',
                marginBottom: '18px',
              }}
            >
              Grátis até 50 membros · Sem fidelidade
            </div>

            <div
              style={{
                fontSize: '50px',
                fontWeight: 800,
                lineHeight: 1.1,
                letterSpacing: '-0.03em',
                color: '#ffffff',
                display: 'flex',
                flexDirection: 'column',
              }}
            >
              <span>Gestão completa para</span>
              <span style={{ color: '#7dd3fc' }}>Comunidades e Igrejas.</span>
            </div>

            <div
              style={{
                fontSize: '21px',
                lineHeight: 1.42,
                color: '#dbeafe',
                marginTop: '18px',
                fontWeight: 400,
                maxWidth: '630px',
                display: 'flex',
              }}
            >
              Da secretaria e escalas ministeriais à tesouraria com PIX, App PWA e
              portal público — tudo em um só lugar.
            </div>
          </div>

          {/* Base: Pills de módulos */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'row',
              flexWrap: 'wrap',
              gap: '10px',
            }}
          >
            {featurePills.map((pill) => (
              <div
                key={pill}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  backgroundColor: 'rgba(255, 255, 255, 0.11)',
                  border: '1px solid rgba(255, 255, 255, 0.2)',
                  borderRadius: '12px',
                  padding: '8px 14px',
                  fontSize: '14px',
                  fontWeight: 600,
                  color: '#f0f9ff',
                }}
              >
                {pill}
              </div>
            ))}
          </div>
        </div>

        {/* Coluna Direita: Mockup visual executivo */}
        <div
          style={{
            width: '370px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            gap: '16px',
          }}
        >
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
              backgroundColor: 'rgba(7, 21, 54, 0.68)',
              border: '1px solid rgba(147, 197, 253, 0.28)',
              borderRadius: '28px',
              padding: '26px',
              boxShadow: '0 24px 50px rgba(3, 10, 28, 0.45)',
            }}
          >
            <div
              style={{
                display: 'flex',
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingBottom: '12px',
                borderBottom: '1px solid rgba(255, 255, 255, 0.1)',
              }}
            >
              <span
                style={{
                  fontSize: '13px',
                  fontWeight: 700,
                  letterSpacing: '0.08em',
                  textTransform: 'uppercase',
                  color: '#93c5fd',
                }}
              >
                Painel Integrado
              </span>
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'row',
                  gap: '6px',
                }}
              >
                <div
                  style={{
                    width: '9px',
                    height: '9px',
                    borderRadius: '999px',
                    backgroundColor: '#38bdf8',
                  }}
                />
                <div
                  style={{
                    width: '9px',
                    height: '9px',
                    borderRadius: '999px',
                    backgroundColor: '#60a5fa',
                  }}
                />
                <div
                  style={{
                    width: '9px',
                    height: '9px',
                    borderRadius: '999px',
                    backgroundColor: '#34d399',
                  }}
                />
              </div>
            </div>

            {kpiCards.map((card) => (
              <div
                key={card.label}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  backgroundColor: 'rgba(255, 255, 255, 0.07)',
                  border: '1px solid rgba(255, 255, 255, 0.12)',
                  borderRadius: '18px',
                  padding: '15px 18px',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <span
                    style={{
                      fontSize: '13px',
                      fontWeight: 600,
                      color: '#bfdbfe',
                    }}
                  >
                    {card.label}
                  </span>
                  <div
                    style={{
                      width: '8px',
                      height: '8px',
                      borderRadius: '999px',
                      backgroundColor: card.accent,
                    }}
                  />
                </div>
                <span
                  style={{
                    fontSize: '25px',
                    fontWeight: 800,
                    color: '#ffffff',
                    marginTop: '4px',
                    letterSpacing: '-0.02em',
                  }}
                >
                  {card.value}
                </span>
                <span
                  style={{
                    fontSize: '13px',
                    color: '#93c5fd',
                    marginTop: '2px',
                  }}
                >
                  {card.detail}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    ),
    {
      ...IMAGE_SIZE,
      headers: {
        'Cache-Control': 'public, max-age=3600, s-maxage=86400',
      },
    },
  );
}
