// Apparence des composants de Clerk (<SignIn/>, <SignUp/>) aux couleurs du site (globals.css) :
// carte ambre, champs gris clair, bouton orange à texte noir, comme les formulaires de la maquette.

import { frFR } from "@clerk/localizations";

// Traduction française de Clerk, complétée là où elle est restée en anglais
export const localisationClerk = {
  ...frFR,
  formFieldInputPlaceholder__signUpPassword: "Créez un mot de passe",
  unstable__errors: {
    ...frFR.unstable__errors,
    // Inscription avec un courriel déjà utilisé (US-24 critère 3, 11.6). Le lien « Se connecter »
    // est juste sous le formulaire.
    form_identifier_exists__email_address: "Un compte existe déjà avec ce courriel. Connectez-vous plutôt.",
  },
};

export const apparenceClerk = {
  variables: {
    colorPrimary: "#e57f2e", // brule
    colorPrimaryForeground: "#111111", // encre (contraste 6,5:1 sur l'orange)
    colorBackground: "#f9ae18", // ambre
    colorForeground: "#111111",
    colorMutedForeground: "#2b2b2b", // texte secondaire lisible sur l'ambre (ENF-08)
    colorInput: "#eeeeee",
    colorInputForeground: "#111111",
    colorDanger: "#8b0000", // erreurs lisibles sur l'ambre
    borderRadius: "0.75rem",
    fontFamily: "inherit",
    fontSize: "1rem", // suit le bouton A+/A- (html.texte-gros)
  },
  elements: {
    // Le titre de la page (« Me connecter à mon compte : ») remplace celui de Clerk
    header: { display: "none" },
    // Liens « Mot de passe oublié? », « S'inscrire » : l'orange n'est pas lisible sur l'ambre
    footerActionLink: { color: "#111111", fontWeight: "bold", textDecoration: "underline" },
    formFieldAction: { color: "#111111", textDecoration: "underline" },
    cardBox: { width: "100%", maxWidth: "100%", boxShadow: "none" },
    rootBox: { width: "100%" },
  },
};
