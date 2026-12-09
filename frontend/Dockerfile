FROM node:22-alpine

# Le frontend importe des fichiers hors de son dossier : le texte partagé
# Supabase et les captures de la page d’accueil (img/ à la racine). Le contexte
# de build est la racine du dépôt, et l’arborescence de l’image reprend ce même
# décalage.
WORKDIR /workspace/frontend

COPY frontend/package*.json ./

# Pas de package-lock.json dans le dossier frontend (monorepo),
# on utilise donc npm install au lieu de npm ci
RUN npm install

COPY frontend/ ./
COPY supabase/functions/_shared/offerPageText.ts /workspace/supabase/functions/_shared/offerPageText.ts
COPY supabase/functions/_shared/cvthequeResult.ts /workspace/supabase/functions/_shared/cvthequeResult.ts
COPY img/ /workspace/img/

RUN npm run build

EXPOSE 3000

CMD ["npm", "run", "preview"]
