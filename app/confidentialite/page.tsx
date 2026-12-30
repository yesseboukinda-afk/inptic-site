 'use client';

 import Link from 'next/link';

 export default function ConfidentialitePage() {
   return (
     <main className="legal-page min-h-screen bg-slate-100 px-4 py-12 text-slate-800 sm:py-16">
       <article className="mx-auto max-w-5xl overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-slate-200">
         <header className="border-b border-slate-200 bg-slate-950 px-6 py-10 text-white md:px-12">
           <p className="text-xs font-bold uppercase tracking-[0.24em] text-cyan-300">Protection des données</p>
           <h1 className="mt-3 text-3xl font-black md:text-5xl">Politique de confidentialité</h1>
           <p className="mt-4 max-w-3xl text-sm leading-7 text-slate-200 md:text-base">
             Comment l’INPTIC collecte, utilise, conserve et protège les données liées aux visiteurs, candidats, étudiants et utilisateurs de ses services numériques.
           </p>
           <p className="mt-5 text-xs font-semibold text-slate-400">Dernière mise à jour : 24 décembre 2026</p>
         </header>

         <div className="grid md:grid-cols-[220px_minmax(0,1fr)]">
           <nav aria-label="Sommaire" className="border-b border-slate-200 bg-slate-50 p-6 md:border-b-0 md:border-r md:p-8">
             <p className="text-xs font-bold uppercase tracking-[0.16em] text-slate-500">Sommaire</p>
             <ol className="mt-4 space-y-3 text-sm font-semibold">
               {[
                 ['responsable', '1. Responsable'],
                 ['donnees', '2. Données collectées'],
                 ['finalites', '3. Finalités'],
                 ['base', '4. Principes'],
                 ['destinataires', '5. Destinataires'],
                 ['conservation', '6. Conservation'],
                 ['cookies', '7. Cookies'],
                 ['droits', '8. Vos droits'],
                 ['securite', '9. Sécurité'],
                 ['contact', '10. Contact'],
               ].map(([id, label]) => (
                 <li key={id}><a className="text-slate-600 hover:text-blue-700" href={`#${id}`}>{label}</a></li>
               ))}
             </ol>
           </nav>

           <div className="legal-content px-6 py-8 text-sm leading-7 text-slate-700 md:px-10 md:py-10 md:text-base">
             <section id="responsable" className="legal-section">
               <h2>1. Responsable du traitement</h2>
               <p>L’Institut National de la Poste, des Technologies de l’Information et de la Communication est responsable du traitement des données collectées par ses services numériques, selon les finalités décrites dans cette politique.</p>
             </section>

             <section id="donnees" className="legal-section">
               <h2>2. Données personnelles collectées</h2>
               <p>Selon les fonctionnalités utilisées, nous pouvons traiter :</p>
               <ul>
                 <li>les données d’identification : nom, prénom, adresse électronique, téléphone et informations de compte ;</li>
                 <li>les données de candidature ou de préinscription : formation, parcours, pièces justificatives et informations nécessaires aux admissions ;</li>
                 <li>les données liées aux services numériques : favoris, collections, activité de lecture, préférences linguistiques et consentement aux cookies ;</li>
                 <li>les données techniques strictement nécessaires : adresse IP, type de navigateur, journaux de connexion et pages consultées.</li>
               </ul>
             </section>

             <section id="finalites" className="legal-section">
               <h2>3. Finalités de l’utilisation</h2>
               <p>Vos données peuvent être utilisées pour gérer les comptes, authentifier les utilisateurs, traiter les demandes de candidature, assurer le suivi administratif, fournir les services demandés, prévenir les abus, améliorer le portail et respecter nos obligations légales.</p>
             </section>

             <section id="base" className="legal-section">
               <h2>4. Principes de traitement</h2>
               <p>Nous cherchons à limiter la collecte aux informations nécessaires, à traiter les données de façon loyale et documentée, à vérifier leur exactitude et à ne les conserver que pendant la durée utile aux opérations concernées ou aux obligations applicables.</p>
             </section>

             <section id="destinataires" className="legal-section">
               <h2>5. Destinataires et sous-traitants</h2>
               <p>Les données peuvent être accessibles aux personnes habilitées de l’INPTIC selon leurs missions. Elles peuvent également être confiées à des prestataires techniques nécessaires à l’hébergement, à l’authentification, à la messagerie ou à la mesure d’audience, uniquement dans la mesure requise et selon les engagements de confidentialité applicables.</p>
               <p>Nous ne vendons ni ne louons les données personnelles à des tiers à des fins publicitaires.</p>
             </section>

             <section id="conservation" className="legal-section">
               <h2>6. Durées de conservation</h2>
               <p>Les durées varient selon la nature du traitement. Les sessions sont généralement limitées à 30 jours. Les dossiers candidats, documents administratifs et contenus associés sont conservés pendant la durée nécessaire au processus concerné, puis selon les règles institutionnelles et légales applicables.</p>
             </section>

             <section id="cookies" className="legal-section">
               <h2>7. Cookies et préférences</h2>
               <div className="legal-table-wrap">
                 <table>
                   <thead><tr><th>Cookie / technologie</th><th>Finalité</th><th>Durée</th></tr></thead>
                   <tbody>
                     <tr><td><code>inptic_session</code></td><td>Authentification et maintien de votre session</td><td>30 jours maximum, déconnexion après 25 minutes d’inactivité</td></tr>
                     <tr><td><code>inptic_cookie_consent</code></td><td>Mémorisation de votre choix de consentement</td><td>6 mois</td></tr>
                     <tr><td><code>inptic_analytics_id</code></td><td>Identification nécessaire pour liker puis retirer un like sur une actualité</td><td>1 an</td></tr>
                     <tr><td><code>inptic_club_voter</code></td><td>Mémorisation du vote pour éviter les doubles likes sur les clubs</td><td>1 an</td></tr>
                     <tr><td><code>inptic_oauth_state</code></td><td>Sécurisation temporaire du parcours de connexion Google</td><td>10 minutes</td></tr>
                   </tbody>
                 </table>
               </div>
               <p>Les cookies nécessaires sont activés pour assurer l’authenticité de votre session. La mesure d’audience reste désactivée jusqu’à votre acceptation. Vous pouvez modifier votre choix depuis « Préférences cookies » en bas de page.</p>
             </section>

             <section id="droits" className="legal-section">
               <h2>8. Vos droits</h2>
               <p>Sous réserve des conditions applicables, vous pouvez demander l’accès à vos données, leur rectification, leur effacement, la limitation de leur traitement ou l’opposition à certains usages. Une preuve d’identité peut être demandée pour traiter une demande avec sécurité.</p>
             </section>

             <section id="securite" className="legal-section">
               <h2>9. Sécurité</h2>
               <p>Nous mettons en œuvre des mesures techniques et organisationnelles adaptées : contrôle d’accès, mots de passe protégés, journaux de sécurité, communications sécurisées et restriction des habilitations. Aucun système en ligne ne garantit toutefois une sécurité absolue.</p>
             </section>

             <section id="contact" className="legal-section">
               <h2>10. Questions et demandes</h2>
               <p>Pour toute question ou exercice de vos droits, utilisez la <Link href="/contact" className="font-semibold text-blue-700 underline">page de contact</Link> ou écrivez à <a className="font-semibold text-blue-700 underline" href="mailto:inptic@inptic-ga.org">inptic@inptic-ga.org</a>.</p>
             </section>
           </div>
         </div>
       </article>
     </main>
   );
 }
