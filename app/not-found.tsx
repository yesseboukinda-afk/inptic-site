import Link from 'next/link';

export default function NotFound() {
  return (
    <main
      style={{
        minHeight: '60vh',
        display: 'grid',
        placeItems: 'center',
        padding: '24px',
        textAlign: 'center',
      }}
    >
      <section>
        <p>Erreur 404</p>
        <h1>Page introuvable</h1>
        <p>La page demandée n&apos;existe pas ou a été déplacée.</p>
        <Link href="/">Retour à l&apos;accueil</Link>
      </section>
    </main>
  );
}
