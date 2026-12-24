 'use client';

 import Link from 'next/link';

 export default function ConditionsUtilisationPage() {
   return (
     <main className="legal-page min-h-screen bg-slate-100 px-4 py-12 text-slate-800 sm:py-16">
       <article className="mx-auto max-w-5xl overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-slate-200">
         <header className="border-b border-slate-200 bg-slate-950 px-6 py-10 text-white md:px-12">
           <p className="text-xs font-bold uppercase tracking-[0.24em] text-cyan-300">Informations légales</p>
           <h1 className="mt-3 text-3xl font-black md:text-5xl">Conditions d’utilisation</h1>
           <p className="mt-4 max-w-3xl text-sm leading-7 text-slate-200 md:text-base">
             Règles applicables à l’accès et à l’utilisation du portail numérique de l’Institut National de la Poste, des Technologies de l’Information et de la Communication.
           </p>
           <p className="mt-5 text-xs font-semibold text-slate-400">Dernière mise à jour : 24 décembre 2026</p>
         </header>

         <div className="grid md:grid-cols-[220px_minmax(0,1fr)]">
           <nav aria-label="Sommaire" className="border-b border-slate-200 bg-slate-50 p-6 md:border-b-0 md:border-r md:p-8">
             <p className="text-xs font-bold uppercase tracking-[0.16em] text-slate-500">Sommaire</p>
             <ol className="mt-4 space-y-3 text-sm font-semibold">
               {[
                 ['acceptation', '1. Acceptation'],
                 ['services', '2. Services concernés'],
                 ['comptes', '3. Comptes utilisateurs'],
                 ['usages', '4. Usages autorisés'],
                 ['contenus', '5. Contenus et propriété'],
                 ['donnees', '6. Données personnelles'],
                 ['disponibilite', '7. Disponibilité'],
                 ['modifications', '8. Mise à jour'],
                 ['contact', '9. Contact'],
               ].map(([id, label]) => (
                 <li key={id}><a className="text-slate-600 hover:text-blue-700" href={`#${id}`}>{label}</a></li>
               ))}
             </ol>
           </nav>

           <div className="legal-content px-6 py-8 text-sm leading-7 text-slate-700 md:px-10 md:py-10 md:text-base">
             <section id="acceptation" className="legal-section">
               <h2>1. Acceptation des conditions</h2>
               <p>En accédant au site ou en utilisant l’un de ses services, vous confirmez avoir lu, compris et accepté les présentes conditions. Si vous utilisez un compte au nom d’un établissement, d’une organisation ou d’un tiers, vous garantissez être habilité à accepter ces règles pour cette entité.</p>
               <p>Ces conditions peuvent être complétées par des règles propres à certains espaces, notamment les concours, admissions, bibliothèques, clubs, alumni ou services administratifs.</p>
             </section>

             <section id="services" className="legal-section">
               <h2>2. Services concernés</h2>
               <p>Le portail informe sur les formations, admissions, concours, résultats, actualités, partenariats et services de l’INPTIC. Il peut également permettre la création de comptes, le dépôt de dossiers, l’accès à des documents et l’utilisation d’outils numériques réservés aux étudiants ou au personnel.</p>
             </section>

             <section id="comptes" className="legal-section">
               <h2>3. Comptes utilisateurs</h2>
               <p>Vous devez fournir des informations exactes, actuelles et vérifiables lors de la création d’un compte. Vous êtes responsable de la confidentialité de vos identifiants et de toute activité effectuée depuis votre session.</p>
               <ul>
                 <li>Ne communiquez jamais votre mot de passe ou votre jeton de connexion.</li>
                 <li>Signalez rapidement tout accès suspect ou toute perte d’identifiants.</li>
                 <li>L’INPTIC peut suspendre un compte utilisé frauduleusement ou en violation des présentes règles.</li>
               </ul>
             </section>

             <section id="usages" className="legal-section">
               <h2>4. Usages autorisés et interdictions</h2>
               <p>Le site doit être utilisé conformément aux lois applicables, aux règles institutionnelles et aux usages académiques. Il est notamment interdit de :</p>
               <ul>
                 <li>tenter d’accéder à des données, espaces ou comptes sans autorisation ;</li>
                 <li>introduire des logiciels malveillants, automatiser des accès abusifs ou perturber les services ;</li>
                 <li>publier des contenus mensongers, haineux, nuisibles, contrefaits ou portant atteinte aux droits d’autrui ;</li>
                 <li>utiliser les marques, textes ou documents du site pour une finalité trompeuse ou commerciale non autorisée ;</li>
                 <li>supprimer, contourner ou altérer les mesures de sécurité et de traçabilité.</li>
               </ul>
             </section>

             <section id="contenus" className="legal-section">
               <h2>5. Contenus et propriété intellectuelle</h2>
               <p>Sauf mention contraire, les éléments du site — textes, graphismes, logos, photographies, vidéos, documents et logiciels — sont protégés par les droits de propriété intellectuelle applicables.</p>
               <p>La consultation personnelle est autorisée. Toute reproduction, redistribution ou publication, totale ou substantielle, doit faire l’objet d’une autorisation préalable lorsque cette utilisation dépasse le cadre privé ou éducatif licite. Les ouvrages, ressources ou documents externes restent soumis aux droits de leurs auteurs ou titulaires.</p>
             </section>

             <section id="donnees" className="legal-section">
               <h2>6. Protection des données personnelles</h2>
               <p>Les traitements effectués par l’INPTIC sont décrits dans la <Link href="/confidentialite" className="font-semibold text-blue-700 underline">Politique de confidentialité</Link>. Vous disposez notamment de droits d’accès, de rectification, d’effacement, de limitation ou d’opposition selon les cas prévus par la réglementation applicable.</p>
             </section>

             <section id="disponibilite" className="legal-section">
               <h2>7. Disponibilité, exactitude et responsabilité</h2>
               <p>L’INPTIC s’efforce de maintenir le portail disponible et les informations à jour. Toutefois, les contenus sont fournis sans garantie absolue d’exhaustivité, d’absence d’erreur, de disponibilité permanente ou d’adaptation à un besoin particulier.</p>
               <p>Les dates, procédures et résultats officiels sont ceux publiés ou confirmés par les services habilités. Le site peut être suspendu pour maintenance, sécurité, évolution technique ou décision institutionnelle. Les liens vers des ressources tierces sont proposés pour commodité : leur contenu relève de leurs éditeurs respectifs.</p>
             </section>

             <section id="modifications" className="legal-section">
               <h2>8. Mise à jour des conditions</h2>
               <p>Les présentes conditions peuvent évoluer pour refléter les changements des services, des obligations applicables ou de la sécurité du portail. La date de mise à jour est indiquée en haut de cette page. La poursuite de l’utilisation après modification vaut acceptation de la version publiée.</p>
             </section>

             <section id="contact" className="legal-section">
               <h2>9. Contact</h2>
               <p>Pour toute question relative à ces conditions, aux droits associés à un compte ou à l’utilisation d’un contenu, contactez l’INPTIC via la <Link href="/contact" className="font-semibold text-blue-700 underline">page de contact</Link> ou à <a className="font-semibold text-blue-700 underline" href="mailto:inptic@inptic-ga.org">inptic@inptic-ga.org</a>.</p>
             </section>
           </div>
         </div>
       </article>
     </main>
   );
 }
