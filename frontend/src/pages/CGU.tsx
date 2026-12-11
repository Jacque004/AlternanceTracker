import { Link } from 'react-router-dom';
import { legalConfig } from '../config/legal';
import { formatDisplayDate } from '../utils/dateDisplay';

const CGU = () => (
  <div className="max-w-3xl mx-auto">
    <h1 className="text-2xl font-bold text-gray-900 mb-2">Conditions générales d'utilisation</h1>
    <p className="text-sm text-gray-500 mb-6">
      Dernière mise à jour : {formatDisplayDate(legalConfig.lastLegalUpdate)}
      {' · '}
      Version {legalConfig.termsVersion}
    </p>
    <div className="prose prose-sm text-gray-700 space-y-4">
      <p>
        Les présentes conditions générales d'utilisation (CGU) régissent l'accès et l'utilisation du
        service {legalConfig.serviceName} proposé par {legalConfig.editorName}.
      </p>
      <p>
        En créant un compte ou en utilisant le service, vous acceptez sans réserve les présentes CGU.
        Si vous n'acceptez pas ces conditions, veuillez ne pas utiliser le service.
      </p>

      <h2 className="text-lg font-semibold mt-6 text-gray-900">1. Éditeur du service</h2>
      <p>
        Le service {legalConfig.serviceName} est édité par :<br />
        <strong>{legalConfig.editorName}</strong>, {legalConfig.editorForm}.<br />
        Personne physique établie en France ({legalConfig.editorAddress}). L’adresse postale du domicile
        n’est pas affichée sur le site. Elle est envoyée sur demande à l’adresse e-mail ci-dessous, et
        tenue à la disposition de la CNIL.
      </p>
      <p>
        Contact :{' '}
        <a
          href={`mailto:${legalConfig.contactEmail}`}
          className="text-primary-600 hover:underline"
        >
          {legalConfig.contactEmail}
        </a>
      </p>
      <p>
        {legalConfig.contactWebsite && (
          <>
            Site web:{' '}
            <a
              href={legalConfig.contactWebsite}
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary-600 hover:underline"
            >
              {legalConfig.contactWebsite}
            </a>
          </>
        )}
        {legalConfig.contactWebsite && legalConfig.contactLinkedIn && ' · '}
        {legalConfig.contactLinkedIn && (
          <>
            LinkedIn:{' '}
            <a
              href={legalConfig.contactLinkedIn}
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary-600 hover:underline"
            >
              {legalConfig.contactLinkedIn}
            </a>
          </>
        )}
      </p>

      <h2 className="text-lg font-semibold mt-6 text-gray-900">2. Objet du service</h2>
      <p>{legalConfig.serviceName} est un outil d'aide à la recherche d'alternance permettant notamment :</p>
      <ul className="list-disc pl-6 space-y-1">
        <li>le suivi des candidatures (entreprises, postes, statuts, relances)</li>
        <li>la préparation et l&apos;amélioration du CV (conseils, analyse)</li>
        <li>la génération de lettres de motivation et la préparation d&apos;entretien</li>
        <li>un calendrier de rythme d&apos;alternance, que vous pouvez ouvrir à un recruteur par un lien</li>
        <li>l&apos;analyse d&apos;offres d&apos;emploi et des conseils de candidature</li>
      </ul>
      <p>
        Le lien de calendrier est public pour quiconque le détient. Par défaut il ne contient pas votre nom.
        Vous restez responsable des informations que vous choisissez d&apos;y ajouter et des personnes à qui
        vous l&apos;envoyez.
      </p>

      <h2 className="text-lg font-semibold mt-6 text-gray-900">3. Inscription et compte</h2>
      <p>
        L&apos;utilisation de certaines fonctionnalités nécessite la création d&apos;un compte. Vous vous engagez à
        fournir des informations exactes et à maintenir à jour vos données. Vous confirmez avoir au moins{' '}
        {legalConfig.minimumAge} ans. Vous êtes responsable de la
        confidentialité de vos identifiants et de toute activité réalisée depuis votre compte. La création
        d&apos;un compte avec Google suit les mêmes conditions : elles sont confirmées à la première utilisation
        si elles ne l&apos;ont pas déjà été, et de nouveau lorsque la version des documents change. Vous pouvez
        supprimer le compte depuis cet écran sans les accepter.
      </p>

      <h2 className="text-lg font-semibold mt-6 text-gray-900">4. Règles d'utilisation</h2>
      <p>Vous vous engagez à :</p>
      <ul className="list-disc pl-6 space-y-1">
        <li>utiliser le service de manière conforme aux lois et règlements en vigueur</li>
        <li>ne pas usurper l'identité d'autrui ni fournir de fausses informations</li>
        <li>ne pas tenter de porter atteinte au fonctionnement du service</li>
      </ul>

      <h2 className="text-lg font-semibold mt-6 text-gray-900">5. Données personnelles</h2>
      <p>
        Pour toute information sur le traitement de vos données personnelles et vos droits, veuillez
        consulter la{' '}
        <Link to="/politique-confidentialite" className="text-primary-600 hover:underline">
          Politique de confidentialité
        </Link>
        .
      </p>

      <p className="mt-8 pt-4 border-t border-gray-200">
        <Link to="/register" className="text-primary-600 hover:underline">
          Retour à l'inscription
        </Link>
        {' · '}
        <Link to="/politique-confidentialite" className="text-primary-600 hover:underline">
          Politique de confidentialité
        </Link>
      </p>
    </div>
  </div>
);

export default CGU;

