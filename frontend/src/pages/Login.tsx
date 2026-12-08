import { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useSupabaseAuth } from '../contexts/SupabaseAuthContext';
import GoogleSignInButton from '../components/GoogleSignInButton';
import toast from '../components/toast';
import type { NextLocation } from '../utils/safeNextPath';
import { POST_LOGIN_PATH_KEY, safeNextPath, safeNextPathFromString } from '../utils/safeNextPath';

const AuthDivider = () => (
  <div className="relative my-6">
    <div className="absolute inset-0 flex items-center" aria-hidden>
      <div className="w-full border-t border-gray-200" />
    </div>
    <div className="relative flex justify-center text-sm">
      <span className="bg-white px-3 text-gray-500">ou</span>
    </div>
  </div>
);

const Login = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const { signIn, signInWithGoogle, session, loading: authLoading } = useSupabaseAuth();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (authLoading || !session) return;
    const from = (location.state as { from?: NextLocation } | null)?.from;
    let stored: string | null = null;
    try {
      stored = sessionStorage.getItem(POST_LOGIN_PATH_KEY);
    } catch {
      stored = null;
    }
    const target = from ? safeNextPath(from) : safeNextPathFromString(stored);
    navigate(target, { replace: true });
  }, [authLoading, session, location.state, navigate]);

  useEffect(() => {
    if (searchParams.get('confirmed') === '1') {
      toast.success('Email confirmé ! Vous pouvez maintenant vous connecter.');
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const { error } = await signIn(email, password);
      if (error) {
        let errorMessage = 'Erreur lors de la connexion';
        if (error.message.includes('Invalid login credentials') ||
            error.message.includes('email') ||
            error.message.includes('password')) {
          errorMessage = 'Email ou mot de passe incorrect';
        } else if (error.message.includes('Email not confirmed')) {
          errorMessage = 'Veuillez confirmer votre email avant de vous connecter';
        } else if (error.message.includes('Too many requests')) {
          errorMessage = 'Trop de tentatives. Veuillez réessayer plus tard';
        } else {
          errorMessage = error.message || errorMessage;
        }
        toast.error(errorMessage);
      }
    } catch {
      toast.error('Une erreur inattendue s\'est produite. Veuillez réessayer.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setGoogleLoading(true);

    try {
      const { error } = await signInWithGoogle();
      if (error) {
        toast.error(error.message || 'Impossible de se connecter avec Google');
      }
    } catch {
      toast.error('Une erreur inattendue s\'est produite. Veuillez réessayer.');
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 py-6 sm:py-10 px-4 sm:px-6 lg:px-8">
      <div className="w-full max-w-md">
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5 sm:p-8">
          <div className="text-center mb-6 sm:mb-8">
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">
              Connexion
            </h1>
            <p className="mt-2 text-sm text-gray-600">
              Accédez à votre espace AlternanceTracker
            </p>
            <p className="mt-3 text-sm text-gray-600">
              <Link
                to="/forgot-password"
                className="font-medium text-primary-600 hover:underline"
              >
                Mot de passe oublié ?
              </Link>
            </p>
            <p className="mt-4 text-sm text-gray-600">
              Pas encore de compte ?{' '}
              <Link
                to="/register"
                className="font-medium text-primary-600 hover:text-primary-500 focus:outline-none focus:underline focus:ring-2 focus:ring-primary-500 focus:ring-offset-2 rounded"
              >
                Créer un compte
              </Link>
            </p>
          </div>

          <form className="space-y-5" onSubmit={handleSubmit} aria-busy={loading}>
            <div>
              <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-1">
                Adresse email
              </label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
                className="block w-full min-h-[44px] px-3 py-2.5 border border-gray-300 rounded-lg text-base text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500 sm:text-sm"
                placeholder="vous@exemple.fr"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="password" className="block text-sm font-medium text-gray-700 mb-1">
                Mot de passe
              </label>
              <input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                className="block w-full min-h-[44px] px-3 py-2.5 border border-gray-300 rounded-lg text-base text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500 sm:text-sm"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full flex justify-center items-center min-h-[44px] py-2.5 px-4 border border-transparent text-sm font-medium rounded-lg text-white bg-primary-600 hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {loading ? (
                <>
                  <svg
                    className="animate-spin -ml-1 mr-2 h-4 w-4 text-white"
                    fill="none"
                    viewBox="0 0 24 24"
                    aria-hidden
                  >
                    <circle
                      className="opacity-25"
                      cx="12"
                      cy="12"
                      r="10"
                      stroke="currentColor"
                      strokeWidth="4"
                    />
                    <path
                      className="opacity-75"
                      fill="currentColor"
                      d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                    />
                  </svg>
                  Connexion...
                </>
              ) : (
                'Se connecter'
              )}
            </button>
          </form>

          <AuthDivider />

          <GoogleSignInButton
            onClick={handleGoogleSignIn}
            loading={googleLoading}
            disabled={loading}
          />
          <p className="mt-3 text-xs text-gray-500 leading-relaxed">
            Un premier passage par Google demande de confirmer la{' '}
            <Link to="/politique-confidentialite" className="text-primary-600 hover:underline">
              politique de confidentialité
            </Link>{' '}
            et les{' '}
            <Link to="/cgu" className="text-primary-600 hover:underline">
              conditions d&apos;utilisation
            </Link>
            .
          </p>
        </div>
      </div>
    </div>
  );
};

export default Login;
