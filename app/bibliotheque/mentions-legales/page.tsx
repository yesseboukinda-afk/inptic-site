import Link from 'next/link';

export default function LibraryLegalPage() {
  return (
    <main className="legal-page min-h-screen bg-slate-100 px-4 py-12 text-slate-800 sm:py-16">
      <article className="mx-auto max-w-5xl overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-slate-200">
        <header className="border-b border-slate-200 bg-slate-950 px-6 py-10 text-white md:px-12">
          <Link href="/bibliotheque" className="text-sm font-semibold text-cyan-300 hover:underline">← Retour à la bibliothèque</Link>
          <p className="mt-8 text-xs font-bold uppercase tracking-[0.24em] text-cyan-300">Bibliothèque numérique</p>
          <h1 className="mt-3 text-3xl font-black md:text-5xl">Mentions légales</h1>
          <p className="mt-4 max-w-3xl text-sm leading-7 text-slate-200 md:text-base">Informations juridiques concernant l’éditeur, les ressources, les droits d’utilisation et les données liées à l’espace bibliothécaire.</p>
          <p className="mt-5 text-xs font-semibold text-slate-400">Dernière mise à jour : 24 décembre 2026</p>
        </header>
        <div className="legal-content px-6 py-8 text-sm leading-7 text-slate-700 md:px-12 md:py-10 md:text-base">
          <section className="legal-section">
            <h2>Édition et exploitation</h2>
            <p>La bibliothèque numérique est éditée et exploitée dans le cadre du portail de l’Institut National de la Poste, des Technologies de l’Information et de la Communication. Pour toute demande relative à la publication, à l’hébergement ou à l’administration du service, consultez la page de contact officielle.</p>
          </section>

          <section className="legal-section">
            <h2>Nature des ressources</h2>
            <p>La bibliothèque peut proposer des documents institutionnels, cours, ouvrages numériques, supports pédagogiques et ressources mises à disposition par les services de l’INPTIC. Certains documents peuvent être soumis à une licence, à une restriction d’accès ou à des conditions propres à leur auteur.</p>
          </section>

          <section className="legal-section">
            <h2>Droits sur les documents</h2>
            <p>Chaque document appartient à son auteur ou à ses titulaires de droits, sauf indication contraire. Toute personne publiant une ressource doit disposer des droits nécessaires et respecter les contrats de diffusion, les licences applicables et les droits des tiers.</p>
            <p>La simple disponibilité d’un document ne confère aucun droit de reproduction, modification, redistribution ou usage commercial. Toute utilisation doit respecter les mentions de droits, les citations autorisées et les exceptions applicables.</p>
          </section>

          <section className="legal-section">
            <h2>Contributions et contenus signalés</h2>
            <p>Les utilisateurs ne peuvent pas télécharger, envoyer ou rendre accessible un document contrefait, illicite, confidentiel sans droit de diffusion ou portant atteinte à une personne ou à une institution.</p>
            <p>Un contenu signalé peut être temporairement restreint puis retiré après vérification. L’INPTIC peut conserver les éléments nécessaires à une enquête, à la sécurité du service ou au respect d’une obligation institutionnelle ou légale.</p>
          </section>

          <section className="legal-section">
            <h2>Compte, favoris et suivi de lecture</h2>
            <p>Les collections, favoris, éléments empruntés ou téléchargés selon les modalités du service et la progression de lecture peuvent être associés au compte utilisateur afin de permettre la continuité du parcours.</p>
            <p>Le titulaire du compte doit protéger ses identifiants et ne pas partager son accès. Toute anomalie relative à des documents, favoris ou emprunts doit être signalée.</p>
          </section>

          <section className="legal-section">
            <h2>Données personnelles</h2>
            <p>Les traitements associés à la bibliothèque sont soumis à la politique générale de confidentialité. Les informations liées au compte sont utilisées pour contrôler les droits d’accès, assurer le fonctionnement du service, prévenir les abus et améliorer l’expérience.</p>
          </section>

          <section className="legal-section">
            <h2>Responsabilité</h2>
            <p>Les administrateurs prennent raisonnablement soin de maintenir les ressources disponibles et de présenter les informations utiles. Ils ne garantissent pas cependant que tous les documents seront accessibles sans interruption, exempts d’erreur ou adaptés à un usage spécifique.</p>
          </section>

          <section className="legal-section">
            <h2>Nous contacter</h2>
            <div className="mt-4 flex flex-wrap gap-3">
              <Link href="/confidentialite" className="legal-link">Politique de confidentialité</Link>
              <Link href="/conditions-d-utilisation" className="legal-link">Conditions d’utilisation</Link>
              <Link href="/contact" className="legal-link">Contacter l’INPTIC</Link>
              <a href="mailto:inptic@inptic-ga.org" className="legal-link">inptic@inptic-ga.org</a>
            </div>
          </section>
        </div>
      </article>
    </main>
  );
}
