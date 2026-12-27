import React, { useState } from "react";
import { Dices, RotateCw, History, Trash2 } from "lucide-react";

const DES_CLASSIQUES = [4, 6, 8, 10, 12, 20, 100];

export default function LanceurDes() {
  const [faces, setFaces] = useState(6);
  const [customFaces, setCustomFaces] = useState("20");
  const [nombreDes, setNombreDes] = useState(1);
  const [resultats, setResultats] = useState([]);
  const [historique, setHistorique] = useState([]);
  const [isRolling, setIsRolling] = useState(false);

  const lancerDes = () => {
    if (isRolling) return;

    const nbFaces = Math.max(2, Math.min(1000, Number(faces) || 6));
    const nbDes = Math.max(1, Math.min(20, Number(nombreDes) || 1));

    setIsRolling(true);

    const nouveauxResultats = Array.from(
      { length: nbDes },
      () => Math.floor(Math.random() * nbFaces) + 1
    );

    setResultats([]);

    setTimeout(() => {
      setResultats(nouveauxResultats);

      setHistorique(prev => [
        {
          id: Date.now(),
          faces: nbFaces,
          resultats: nouveauxResultats,
          total: nouveauxResultats.reduce((a, b) => a + b, 0),
        },
        ...prev,
      ].slice(0, 10));

      setIsRolling(false);
    }, 1000);
  };

  const choisirDe = (value) => {
    setFaces(value);
    setResultats([]);
  };

  const total = resultats.reduce((a, b) => a + b, 0);

  return (
    <div className="min-h-screen px-4 py-6 md:px-6">
      <div className="max-w-[1200px] mx-auto space-y-6">

        {/* EN-TÊTE */}
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-purple-950 via-purple-900 to-indigo-950 shadow-2xl">
          <div className="absolute inset-0 pointer-events-none overflow-hidden">
            <div className="absolute -top-32 -right-20 w-96 h-96 rounded-full bg-purple-500/20 blur-3xl" />
            <div className="absolute -bottom-40 -left-20 w-96 h-96 rounded-full bg-indigo-500/30 blur-3xl" />
          </div>

          <div className="relative flex flex-col sm:flex-row items-center gap-5 px-5 py-6 md:px-8">
            <div className="bg-white rounded-2xl p-3 shadow-xl">
              <img
                src="https://laloidescartes.vercel.app/logo_loidc_Complet_250.png"
                alt="La Loi des Cartes"
                className="h-16 md:h-20 w-auto object-contain"
              />
            </div>

            <div className="flex-1 text-center sm:text-left">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/20 text-purple-200 text-xs font-bold uppercase tracking-wider">
                <Dices size={15} />
                La Loi des Cartes
              </div>

              <h1 className="mt-2 text-3xl md:text-4xl font-black text-white">
                LANCEUR DE DÉS
              </h1>

              <p className="mt-2 text-sm md:text-base text-purple-100">
                Lancez vos dés et laissez le hasard décider !
              </p>
            </div>
          </div>
        </section>

        {/* CONFIGURATION */}
        <section className="bg-white rounded-3xl shadow-lg border border-gray-100 p-5 md:p-6 space-y-5">
          <div>
            <h2 className="text-lg font-black text-gray-900">
              Choisir son dé
            </h2>
            <p className="text-sm text-gray-500 mt-1">
              Sélectionnez un dé classique ou personnalisez-le.
            </p>
          </div>

          <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
            {DES_CLASSIQUES.map(value => (
              <button
                key={value}
                onClick={() => choisirDe(value)}
                className={`rounded-xl border-2 py-3 font-black transition ${
                  faces === value
                    ? "bg-purple-700 border-purple-700 text-white shadow-lg"
                    : "bg-gray-50 border-gray-200 text-gray-700 hover:border-purple-300"
                }`}
              >
                D{value}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-bold text-gray-700 mb-2">
                Dé personnalisé
              </label>
              <input
                type="number"
                min="2"
                max="1000"
                value={customFaces}
                onChange={e => setCustomFaces(e.target.value)}
                className="w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 font-bold outline-none focus:ring-2 focus:ring-purple-500"
              />
              <button
                onClick={() => choisirDe(
                  Math.max(2, Math.min(1000, Number(customFaces) || 2))
                )}
                className="mt-2 w-full rounded-xl bg-gray-100 hover:bg-purple-100 text-purple-800 font-bold py-2.5 transition"
              >
                Utiliser ce dé
              </button>
            </div>

            <div>
              <label className="block text-sm font-bold text-gray-700 mb-2">
                Nombre de dés
              </label>
              <input
                type="number"
                min="1"
                max="20"
                value={nombreDes}
                onChange={e => setNombreDes(
                  Math.max(1, Math.min(20, Number(e.target.value) || 1))
                )}
                className="w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 font-bold outline-none focus:ring-2 focus:ring-purple-500"
              />
              <p className="text-xs text-gray-400 mt-2">
                De 1 à 20 dés simultanément.
              </p>
            </div>
          </div>
        </section>

        {/* ZONE DE LANCEMENT */}
        <section className="bg-white rounded-3xl shadow-lg border border-gray-100 p-5 md:p-8">
          <div className="text-center">
            <p className="text-sm font-bold uppercase tracking-wider text-gray-400">
              Dé sélectionné
            </p>
            <h2 className="text-3xl font-black text-purple-800 mt-1">
              D{faces}
            </h2>
          </div>

          <div className="flex flex-wrap justify-center gap-5 py-10">
            {Array.from({ length: Math.max(1, Math.min(20, Number(nombreDes) || 1)) }).map((_, index) => (
              <div
                key={`${index}-${isRolling}`}
                className={`dice-cube ${isRolling ? "dice-rolling" : ""}`}
              >
                <div className="dice-face">
                  {isRolling ? "?" : resultats[index] ?? "?"}
                </div>
              </div>
            ))}
          </div>

          {resultats.length > 0 && (
            <div className="text-center mb-6">
              <p className="text-sm text-gray-500 font-semibold">
                Résultat du lancer
              </p>

              <div className="flex flex-wrap justify-center gap-2 mt-3">
                {resultats.map((value, index) => (
                  <span
                    key={index}
                    className="px-4 py-2 rounded-xl bg-purple-100 text-purple-900 font-black text-xl"
                  >
                    {value}
                  </span>
                ))}
              </div>

              <div className="mt-5 inline-flex flex-col items-center rounded-2xl bg-gradient-to-br from-purple-700 to-indigo-700 text-white px-8 py-4 shadow-lg">
                <span className="text-xs uppercase tracking-wider text-purple-200 font-bold">
                  Total
                </span>
                <span className="text-4xl font-black">{total}</span>
              </div>
            </div>
          )}

          <button
            onClick={lancerDes}
            disabled={isRolling}
            className="w-full sm:w-auto mx-auto flex items-center justify-center gap-3 px-10 py-4 rounded-2xl bg-gradient-to-r from-purple-700 to-indigo-700 hover:from-purple-800 hover:to-indigo-800 text-white font-black text-lg shadow-xl transition disabled:opacity-60"
          >
            <RotateCw size={22} className={isRolling ? "animate-spin" : ""} />
            {isRolling ? "Lancer en cours..." : "LANCER LES DÉS"}
          </button>
        </section>

        {/* HISTORIQUE */}
        <section className="bg-white rounded-3xl shadow-lg border border-gray-100 overflow-hidden">
          <div className="flex items-center justify-between p-5 border-b border-gray-100">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center">
                <History size={20} />
              </div>
              <div>
                <h2 className="font-black text-gray-900">
                  Historique des lancers
                </h2>
                <p className="text-sm text-gray-500">
                  Les 10 derniers lancers
                </p>
              </div>
            </div>

            {historique.length > 0 && (
              <button
                onClick={() => setHistorique([])}
                className="p-2 rounded-xl text-gray-400 hover:bg-red-50 hover:text-red-600 transition"
                title="Effacer l'historique"
              >
                <Trash2 size={19} />
              </button>
            )}
          </div>

          <div className="p-5">
            {historique.length === 0 ? (
              <p className="text-center text-sm text-gray-400 py-6">
                Aucun lancer pour le moment.
              </p>
            ) : (
              <div className="space-y-3">
                {historique.map(item => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 rounded-xl bg-gray-50 p-3"
                  >
                    <div className="min-w-0">
                      <p className="font-black text-gray-800">
                        {item.resultats.length} dé(s) D{item.faces}
                      </p>
                      <p className="text-sm text-gray-500 truncate">
                        {item.resultats.join(" + ")}
                      </p>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <p className="text-xs text-gray-400 font-bold">TOTAL</p>
                      <p className="text-xl font-black text-purple-800">
                        {item.total}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* ANIMATION 3D */}
      <style>{`
        .dice-cube {
          width: 76px;
          height: 76px;
          display: flex;
          align-items: center;
          justify-content: center;
          border-radius: 18px;
          background: linear-gradient(145deg, #ffffff, #ddd6fe);
          border: 3px solid #7c3aed;
          box-shadow:
            8px 8px 18px rgba(49, 30, 90, 0.18),
            inset -5px -5px 10px rgba(109, 40, 217, 0.12),
            inset 4px 4px 10px rgba(255,255,255,0.9);
          transform-style: preserve-3d;
          perspective: 500px;
        }

        .dice-face {
          font-size: 30px;
          font-weight: 900;
          color: #5b21b6;
          text-shadow: 1px 2px 2px rgba(0,0,0,0.12);
        }

        .dice-rolling {
          animation: diceRoll 1s ease-in-out;
        }

        @keyframes diceRoll {
          0% { transform: rotateX(0deg) rotateY(0deg) rotateZ(0deg) translateY(0); }
          25% { transform: rotateX(180deg) rotateY(120deg) rotateZ(90deg) translateY(-35px); }
          50% { transform: rotateX(360deg) rotateY(240deg) rotateZ(180deg) translateY(0); }
          75% { transform: rotateX(540deg) rotateY(360deg) rotateZ(270deg) translateY(-18px); }
          100% { transform: rotateX(720deg) rotateY(480deg) rotateZ(360deg) translateY(0); }
        }

        @media (max-width: 640px) {
          .dice-cube {
            width: 62px;
            height: 62px;
            border-radius: 15px;
          }
          .dice-face {
            font-size: 25px;
          }
        }

        @media (prefers-reduced-motion: reduce) {
          .dice-rolling {
            animation-duration: 0.01ms;
          }
        }
      `}</style>
    </div>
  );
}