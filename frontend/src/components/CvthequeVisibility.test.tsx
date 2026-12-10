import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { CvthequeVisibility } from './CvthequeVisibility';
import { applicationService, cvService } from '../services/supabaseService';
import { cvthequeSimulationService } from '../services/cvthequeService';

const simulateCvtheque = vi.fn();

vi.mock('../services/supabaseService', () => ({
  cvService: { getAll: vi.fn().mockResolvedValue([]) },
  applicationService: {
    getAll: vi.fn().mockResolvedValue({ data: [], total: 0 }),
    create: vi.fn(),
  },
  aiService: { simulateCvtheque: (...args: unknown[]) => simulateCvtheque(...args) },
}));

vi.mock('../services/cvthequeService', () => ({
  cvthequeSimulationService: { save: vi.fn() },
}));

const offer = 'Offre d’alternance assistant marketing. Missions : contenus, réseaux sociaux, reporting. Compétences : Excel, Canva. Bac+3. Paris. Rythme 3 jours en entreprise.';
const cvText = 'Alternance marketing. Formation licence. Compétences : Excel, réseaux sociaux. Stage en communication.';

const threeSearches = {
  recherches: [
    { niveau: 'large', poste: 'POSTE LARGE', tout_le_cv: 'CV LARGE', filtres: ['Rayon : 20 km'], profil: 'Profil large.' },
    { niveau: 'specifique', poste: 'POSTE SPECIFIQUE', tout_le_cv: 'CV SPECIFIQUE', filtres: ['Expérience : étudiant'], profil: 'Profil spécifique.' },
    { niveau: 'stricte', poste: 'POSTE STRICT', tout_le_cv: 'CV STRICT', filtres: ['CV mis à jour récemment'], profil: 'Profil strict.' },
  ],
  diagnostic: [
    { niveau: 'large', mots_presents: [{ mot: 'Excel', ou: 'competences' }], mots_absents_possedes: ['Canva'], mots_absents_non_possedes: ['SAP'] },
    { niveau: 'specifique', mots_presents: [{ mot: 'excel', ou: 'experiences' }], mots_absents_possedes: ['Canva'], mots_absents_non_possedes: ['SAP'] },
    { niveau: 'stricte', mots_presents: [], mots_absents_possedes: [], mots_absents_non_possedes: [] },
  ],
  actions: [1, 2, 3, 4, 5].map((rang) => ({ rang, titre: rang === 1 ? '1. Titre 1' : `Titre ${rang}`, detail: `Détail ${rang}` })),
  score_visibilite: 42,
};

describe('CvthequeVisibility', () => {
  beforeEach(() => {
    simulateCvtheque.mockReset();
    vi.mocked(cvService.getAll).mockReset();
    vi.mocked(cvService.getAll).mockResolvedValue([]);
    vi.mocked(applicationService.getAll).mockReset();
    vi.mocked(applicationService.getAll).mockResolvedValue({ data: [], total: 0 });
    vi.mocked(applicationService.create).mockReset();
    vi.mocked(cvthequeSimulationService.save).mockReset();
  });
  it('affiche la mention de simulation et un message si le CV est vide', async () => {
    render(<CvthequeVisibility offerText={offer} jobUrl="" />);

    expect(await screen.findByText('Simulation : estimation indicative, pas une garantie de visibilité.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Lancer la simulation' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Collez votre CV/);
    expect(simulateCvtheque).not.toHaveBeenCalled();
  });

  it('résume le diagnostic, copie une recherche et refuse un score sans candidature', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    simulateCvtheque.mockResolvedValueOnce(threeSearches);

    render(<CvthequeVisibility offerText={offer} jobUrl="" />);
    fireEvent.change(await screen.findByPlaceholderText(/Collez ici votre CV/), {
      target: { value: cvText },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Lancer la simulation' }));

    expect(await screen.findByText('42/100')).toBeInTheDocument();
    expect(screen.getByText('1. Titre 1')).toBeInTheDocument();
    expect(screen.getAllByText('Excel')).toHaveLength(1);
    expect(screen.getByText(/Compétences, Expériences/)).toBeInTheDocument();
    expect(screen.getAllByText('Canva')).toHaveLength(1);
    expect(screen.queryByText('SAP')).not.toBeInTheDocument();
    expect(screen.getByText(/À ne pas inventer/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Voir ces mots/ }));
    expect(screen.getAllByText('SAP')).toHaveLength(1);

    expect(screen.queryByText('POSTE LARGE')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /recruteur taperait/ }));
    expect(screen.getByText('POSTE LARGE')).toBeInTheDocument();
    expect(screen.queryByText('POSTE SPECIFIQUE')).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Copier le champ/ })).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'Copier le champ Poste actuel ou recherché pour la recherche Large' }));
    expect(writeText).toHaveBeenCalledWith('POSTE LARGE');
    fireEvent.click(screen.getByRole('tab', { name: 'Spécifique' }));
    expect(screen.getByText('POSTE SPECIFIQUE')).toBeInTheDocument();
    expect(screen.queryByText('POSTE LARGE')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer le score' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/entreprise et le poste/);
    expect(applicationService.create).not.toHaveBeenCalled();
    expect(cvthequeSimulationService.save).not.toHaveBeenCalled();
  });

  it('affiche le message quand l’IA est indisponible', async () => {
    simulateCvtheque.mockRejectedValueOnce(new Error('L’IA est indisponible pour le moment. Réessayez dans quelques minutes.'));
    render(<CvthequeVisibility offerText={offer} jobUrl="" />);
    fireEvent.change(await screen.findByPlaceholderText(/Collez ici votre CV/), {
      target: { value: cvText },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Lancer la simulation' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/indisponible/);
    expect(screen.queryByText('POSTE LARGE')).not.toBeInTheDocument();
  });

  it('conserve le CV collé si la liste des CV arrive après la saisie', async () => {
    let resolveCvs: (value: never[]) => void = () => undefined;
    vi.mocked(cvService.getAll).mockImplementation(
      () => new Promise((resolve) => {
        resolveCvs = resolve as (value: never[]) => void;
      }),
    );
    render(<CvthequeVisibility offerText={offer} jobUrl="" />);
    const field = await screen.findByPlaceholderText(/Collez ici votre CV/);
    fireEvent.change(field, { target: { value: cvText } });
    await act(async () => {
      resolveCvs([{ id: 'cv-1', title: 'Mon CV', content: { titre_profil: 'Assistant marketing' } }] as never);
    });
    expect(screen.getByPlaceholderText(/Collez ici votre CV/)).toHaveValue(cvText);
    expect(screen.queryByRole('combobox', { name: /Choisir un CV/ })).not.toBeInTheDocument();
  });

  it('signale une offre trop courte', async () => {
    render(<CvthequeVisibility offerText="trop court" jobUrl="" />);
    fireEvent.change(await screen.findByPlaceholderText(/Collez ici votre CV/), {
      target: { value: 'CV suffisamment long pour passer le contrôle de trente caractères minimum.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Lancer la simulation' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/offre est trop court/);
  });
});
