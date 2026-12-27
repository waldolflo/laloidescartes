import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "./supabaseClient";
import {
  ArrowLeft, Archive, CalendarDays, Check, ChevronDown, Clock3,
  Dices, Loader2, MapPin, Minus, Plus, RotateCcw, Search,
  Trophy, Crown,  Palette, UserPlus, Users, X, UserRound, UserRoundPlus
} from "lucide-react";

const LIEU_DEFAUT = "La loi des cartes";

const PLAYER_COLORS = [
  "#ff2828", // Rose
  "#faaf3e", // Orange
  "#ffd634", // Jaune
  "#00ce2d", // Vert
  "#00c9ae", // Turquoise
  "#005ed8", // Bleu
  "#6700dd", // Indigo
  "#9300ce", // Violet
  "#ad00bd", // Mauve
  "#c90072", // Rose clair
];

const randomPlayerColor = (usedColors = []) => {
  const availableColors = PLAYER_COLORS.filter(
    color => !usedColors.includes(color)
  );

  const colorsToChooseFrom = availableColors.length > 0
    ? availableColors
    : PLAYER_COLORS;

  return colorsToChooseFrom[
    Math.floor(Math.random() * colorsToChooseFrom.length)
  ];
};

const sortPlayersByScore = (players) =>
  [...players]
    .sort((a, b) => {
      const difference = (Number(b.score) || 0) - (Number(a.score) || 0);
      return difference || (a.sort_order ?? 0) - (b.sort_order ?? 0);
    })
    .map((player, index) => ({
      ...player,
      sort_order: index,
    }));

const getPlayerRanking = (players) => {
  const getScore = (player) => {
    const score = Number(player.score);
    return Number.isFinite(score) ? score : 0;
  };

  const sortGroup = (group) => [...group].sort((a, b) => {
    const difference = getScore(b) - getScore(a);
    return difference || (a.sort_order ?? 0) - (b.sort_order ?? 0);
  });

  // Séparer les vainqueurs désignés des autres joueurs
  const winners = sortGroup(players.filter(p => p.is_winner));
  const others = sortGroup(players.filter(p => !p.is_winner));

  // Les vainqueurs désignés sont toujours affichés en premier
  const ordered = [...winners, ...others];
  const ranks = new Map();

  // Tous les vainqueurs désignés obtiennent le rang 1
  winners.forEach(player => {
    ranks.set(player.id, 1);
  });

  // Les autres commencent après le nombre de vainqueurs désignés
  let previousScore = null;
  let rank = winners.length + 1;

  others.forEach((player, index) => {
    const score = getScore(player);

    if (index === 0 || score !== previousScore) {
      rank = winners.length + index + 1;
    }

    ranks.set(player.id, rank);
    previousScore = score;
  });

  return { ordered, ranks, winners };
};
    
const dateLocale = (date) => date
  ? new Date(`${date}T12:00:00`).toLocaleDateString("fr-FR", {
      weekday: "long", day: "numeric", month: "long", year: "numeric"
    })
  : "";

const nowDate = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const nowTime = () => {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

export default function CompteurPoints({ user, authUser }) {
  const currentUser = user || authUser;
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const compteurId = searchParams.get("id");

  const [compteurs, setCompteurs] = useState([]);
  const [compteur, setCompteur] = useState(null);
  const [joueurs, setJoueurs] = useState([]);
  const [participants, setParticipants] = useState([]);
  const [jeux, setJeux] = useState([]);
  const [lieux, setLieux] = useState([LIEU_DEFAUT]);
  const [archivesDisponibles, setArchivesDisponibles] = useState([]);
  const [showCreation, setShowCreation] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showArchiveConfirm, setShowArchiveConfirm] = useState(false);
  const [archiveDate, setArchiveDate] = useState(nowDate());
  const [archiveTime, setArchiveTime] = useState(nowTime());
  const [error, setError] = useState("");

  const [archiveSearch, setArchiveSearch] = useState("");
  const [selectedArchive, setSelectedArchive] = useState(null);
  const [gameSearch, setGameSearch] = useState("");
  const [selectedGame, setSelectedGame] = useState(null);
  const [gameDropdownOpen, setGameDropdownOpen] = useState(false);
  const [selectedLieu, setSelectedLieu] = useState(LIEU_DEFAUT);
  const [customLieu, setCustomLieu] = useState("");
  const [datePartie, setDatePartie] = useState(nowDate());
  const [heurePartie, setHeurePartie] = useState(nowTime());
  const [participantSearch, setParticipantSearch] = useState("");
  const [newPlayerName, setNewPlayerName] = useState("");
  const [customPoints, setCustomPoints] = useState({});
  const [showParticipantsModal, setShowParticipantsModal] = useState(false);

  const canManageCounter = Boolean(
    compteur && (
      currentUser?.role === "admin" ||
      String(compteur.user_id) === String(currentUser?.id) ||
      String(compteur.partie_createur_id) === String(currentUser?.id)
    )
  );

  const fetchCompteurs = useCallback(async () => {
    if (!currentUser?.id) return;
    const { data, error: fetchError } = await supabase
      .from("compteurs_points")
      .select("id, user_id, jeu_id, game_name, lieu, date_partie, heure_partie, created_at, partie_id")
      .eq("status", "active")
      .order("updated_at", { ascending: false });
    if (fetchError) throw fetchError;
    setCompteurs(data || []);
  }, [currentUser?.id]);

  const loadSetupData = useCallback(async () => {
    const [gamesResult, placesResult, partiesResult, usersResult, playersResult] = await Promise.all([
      supabase.from("jeux").select("id, nom, max_joueurs, couverture_url").order("nom"),
      supabase.from("parties").select("lieu"),
      supabase.from("parties").select("id, jeu_id, date_partie, heure_partie, lieu, nom, jeux(id, nom, max_joueurs, couverture_url)").lte("date_partie", nowDate()).order("date_partie", { ascending: false }),
      supabase.from("profils").select("id, nom").order("nom"),
      supabase.from("joueurs").select("id, nom, actif").eq("actif", true).order("nom")
    ]);
    if (gamesResult.error) throw gamesResult.error;
    if (placesResult.error) throw placesResult.error;
    if (partiesResult.error) throw partiesResult.error;
    if (usersResult.error) throw usersResult.error;
    if (playersResult.error) throw playersResult.error;

    const uniquePlaces = [...new Set([LIEU_DEFAUT, ...(placesResult.data || []).map(p => p.lieu).filter(Boolean)])];
    setJeux(gamesResult.data || []);
    setLieux(uniquePlaces);
    setJoueurs([
      ...(usersResult.data || []).map(p => ({ type: "user", id: p.id, nom: p.nom || "Utilisateur" })),
      ...(playersResult.data || []).map(p => ({ type: "player", id: p.id, nom: p.nom }))
    ]);

    const partyIds = (partiesResult.data || []).map(p => p.id);
    let inscriptions = [];
    if (partyIds.length) {
      const { data, error: inscriptionsError } = await supabase
        .from("inscriptions")
        .select("id, partie_id, utilisateur_id, joueur_id, rank, score, profils(id, nom), joueurs(id, nom)")
        .in("partie_id", partyIds);
      if (inscriptionsError) throw inscriptionsError;
      inscriptions = data || [];
    }
    const partiesSansScores = (partiesResult.data || []).filter(p => {
      const rows = inscriptions.filter(i => i.partie_id === p.id);
      return !rows.some(i => i.score !== null && i.score !== undefined || i.rank !== null && i.rank !== undefined);
    }).map(p => ({
      ...p,
      participants: inscriptions.filter(i => i.partie_id === p.id)
    }));
    setArchivesDisponibles(partiesSansScores);
  }, []);

  const loadCompteur = useCallback(async (id) => {
    if (!id) return;
    setLoading(true);
    setError("");
    try {
      const { data, error: counterError } = await supabase
        .from("compteurs_points")
        .select("*, compteurs_points_joueurs(*)")
        .eq("id", id)
        .single();
      if (counterError) throw counterError;

      // Récupérer le créateur de la partie associée au compteur
      let partieCreateurId = null;

      if (data.partie_id) {
        const { data: partieData, error: partieError } = await supabase
          .from("parties")
          .select("utilisateur_id")
          .eq("id", data.partie_id)
          .maybeSingle();

        if (partieError) {
          console.error("Erreur récupération créateur partie :", partieError);
        }

        partieCreateurId = partieData?.utilisateur_id || null;
      }

      let couvertureUrl = null;

      if (data.jeu_id) {
        const { data: gameData } = await supabase
          .from("jeux")
          .select("couverture_url")
          .eq("id", data.jeu_id)
          .maybeSingle();

        couvertureUrl = gameData?.couverture_url || null;
      }

      setCompteur({
        ...data,
        couverture_url: couvertureUrl,
        partie_createur_id: partieCreateurId,
      });

      setParticipants(
        sortPlayersByScore(data.compteurs_points_joueurs || [])
      );
      setShowCreation(false);
    } catch (e) {
      console.error(e);
      setError(e.message || "Impossible de charger ce compteur.");
      setCompteur(null);
    } finally {
      setLoading(false);
    }
  }, [currentUser?.id]);

  useEffect(() => {
    if (!currentUser?.id) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        await Promise.all([fetchCompteurs(), loadSetupData()]);
        if (!cancelled && compteurId) await loadCompteur(compteurId);
        else if (!cancelled) {
          setCompteur(null);
          setParticipants([]);
        }
      } catch (e) {
        console.error(e);
        if (!cancelled) setError(e.message || "Erreur lors du chargement.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [currentUser?.id, compteurId, fetchCompteurs, loadSetupData, loadCompteur]);

  const jeuxFiltres = useMemo(() => {
    const q = gameSearch.trim().toLocaleLowerCase("fr");
    if (!q) return jeux.slice(0, 8);
    return jeux.filter(j => j.nom?.toLocaleLowerCase("fr").includes(q)).slice(0, 8);
  }, [jeux, gameSearch]);

  const archivesFiltrees = useMemo(() => {
    const q = archiveSearch.trim().toLocaleLowerCase("fr");
    return archivesDisponibles.filter(p => {
      const text = `${p.jeux?.nom || p.nom || ""} ${p.lieu || ""} ${p.date_partie || ""}`.toLocaleLowerCase("fr");
      return !q || text.includes(q);
    }).slice(0, 12);
  }, [archivesDisponibles, archiveSearch]);

  const participantsFiltres = useMemo(() => {
    const q = participantSearch.trim().toLocaleLowerCase("fr");
    return joueurs.filter(j => !participants.some(p => p.participant_type === j.type && String(p.participant_id) === String(j.id)) && (!q || j.nom.toLocaleLowerCase("fr").includes(q))).slice(0, 12);
  }, [joueurs, participants, participantSearch]);

  const resetCreation = () => {
    setSelectedArchive(null);
    setArchiveSearch("");
    setSelectedGame(null);
    setGameSearch("");
    setSelectedLieu(LIEU_DEFAUT);
    setCustomLieu("");
    setDatePartie(nowDate());
    setHeurePartie(nowTime());
    setParticipants([]);
    setError("");
  };

  const selectArchivedParty = (party) => {
    setSelectedArchive(party);
    setSelectedGame(party.jeux || null);
    setGameSearch(party.jeux?.nom || party.nom || "");
    setSelectedLieu(party.lieu || LIEU_DEFAUT);
    setCustomLieu("");
    setDatePartie(party.date_partie || nowDate());
    setHeurePartie((party.heure_partie || nowTime()).slice(0, 5));
    const mapped = (party.participants || []).map((i, index) => ({
      id: null,
      inscription_id: i.id,
      participant_type: i.utilisateur_id ? "user" : "player",
      participant_id: i.utilisateur_id || i.joueur_id,
      player_name: i.profils?.nom || i.joueurs?.nom || "Joueur",
      score: 0,
      sort_order: index
    }));
    setParticipants(mapped);
  };

  const addParticipant = (player) => {
    setParticipants(prev => [...prev, {
      id: null,
      inscription_id: null,
      participant_type: player.type,
      participant_id: player.id,
      player_name: player.nom,
      score: 0,
      sort_order: prev.length
    }]);
    setParticipantSearch("");
  };

  const createGuest = () => {
    const name = newPlayerName.trim();
    if (!name) return;
    if (participants.some(p => p.player_name.toLocaleLowerCase("fr") === name.toLocaleLowerCase("fr"))) {
      setError("Ce joueur est déjà dans la liste.");
      return;
    }
    setParticipants(prev => [...prev, {
      id: null,
      inscription_id: null,
      participant_type: "new",
      participant_id: null,
      player_name: name,
      score: 0,
      sort_order: prev.length
    }]);
    setNewPlayerName("");
    setError("");
  };

  const saveNewCounter = async (chooseFirstPlayer = false) => {
    setError("");
    if (!selectedArchive && !selectedGame) return setError("Sélectionnez une partie archivée ou un jeu.");
    if (!participants.length) return setError("Ajoutez au moins un joueur.");
    if (!currentUser?.id) return setError("Vous devez être connecté.");
    const place = selectedLieu === "__autre__" ? customLieu.trim() : selectedLieu;
    if (!place) return setError("Choisissez ou indiquez un lieu.");
    setSaving(true);
    try {
      const game = selectedArchive?.jeux || selectedGame;
      const payload = {
        user_id: currentUser.id,
        partie_id: selectedArchive?.id || null,
        jeu_id: game?.id || null,
        game_name: game?.nom || gameSearch.trim(),
        lieu: place,
        date_partie: datePartie,
        heure_partie: heurePartie,
        status: "active"
      };
      const { data: created, error: createError } = await supabase
        .from("compteurs_points").insert(payload).select("id").single();
      if (createError) throw createError;
      const firstPlayerIndex = chooseFirstPlayer
        ? Math.floor(Math.random() * participants.length)
        : -1;

      const usedColors = [];

      const rows = participants.map((p, index) => {
        const color = p.card_color || randomPlayerColor(usedColors);
        usedColors.push(color);

        return {
          counter_id: created.id,
          inscription_id: p.inscription_id || null,
          participant_type: p.participant_type,
          participant_id: p.participant_id === null ? null : String(p.participant_id),
          player_name: p.player_name,
          score: Number(p.score) || 0,
          sort_order: index,
          card_color: color,
          is_winner: Boolean(p.is_winner),
          is_first_player: index === firstPlayerIndex
        };
      });
      const { error: playersError } = await supabase.from("compteurs_points_joueurs").insert(rows);
      if (playersError) throw playersError;
      await fetchCompteurs();
      setShowCreation(false);
      navigate(`/compteur-points?id=${created.id}`);
    } catch (e) {
      console.error(e);
      setError(e.message || "Impossible de créer le compteur.");
    } finally {
      setSaving(false);
    }
  };

  const persistScores = async (players) => {
    const next = sortPlayersByScore(players).map(p => ({
      ...p,
      score: Number.isFinite(Number(p.score)) ? Number(p.score) : 0,
      card_color: p.card_color || randomPlayerColor(),
      is_winner: Boolean(p.is_winner),
      is_first_player: Boolean(p.is_first_player),
    }));

    setParticipants(next);

    if (!compteur?.id || !next.length) return;

    const updates = next.map(p => ({
      id: p.id,
      counter_id: compteur.id,
      inscription_id: p.inscription_id || null,
      participant_type: p.participant_type,
      participant_id: p.participant_id === null ? null : String(p.participant_id),
      player_name: p.player_name,
      score: p.score,
      sort_order: p.sort_order,
      card_color: p.card_color,
      is_winner: p.is_winner,
    }));

    const { error: updateError } = await supabase
      .from("compteurs_points_joueurs")
      .upsert(updates);

    if (updateError) {
      console.error(updateError);
      setError("La modification n'a pas pu être sauvegardée. Vérifiez votre connexion.");
    } else {
      setError("");

      await supabase
        .from("compteurs_points")
        .update({ updated_at: new Date().toISOString() })
        .eq("id", compteur.id);
    }
  };

  const toggleWinner = async (playerId) => {
    const next = participants.map(p =>
      p.id === playerId
        ? { ...p, is_winner: !p.is_winner }
        : p
    );

    await persistScores(next);
  };

  const changeScore = (playerId, delta) => {
    const next = participants.map(p =>
      p.id === playerId
        ? { ...p, score: (Number(p.score) || 0) + delta }
        : p
    );

    persistScores(next);
  };

  const editScore = (playerId, value) => {
    // Modification temporaire : aucun tri ni sauvegarde pendant la saisie.
    setParticipants(prev =>
      prev.map(p =>
        p.id === playerId
          ? { ...p, score: value }
          : p
      )
    );
  };

  const validateScore = (playerId) => {
    const next = participants.map(p => {
      if (p.id !== playerId) return p;

      const value = Number(p.score);

      return {
        ...p,
        score: p.score === "" || !Number.isFinite(value) ? 0 : value,
      };
    });

    persistScores(next);
  };

  const resetScore = (playerId) => {
    const next = participants.map(p =>
      p.id === playerId ? { ...p, score: 0 } : p
    );

    persistScores(next);
  };

  const changePlayerColor = (playerId, color) => {
    const next = participants.map(p =>
      p.id === playerId ? { ...p, card_color: color } : p
    );

    persistScores(next);
  };

  const removePlayer = async (playerId) => {
    const target = participants.find(p => p.id === playerId);
    if (!target) return;

    if (target.id) {
      const { error: deleteError } = await supabase
        .from("compteurs_points_joueurs")
        .delete()
        .eq("id", target.id);

      if (deleteError) {
        return setError(deleteError.message);
      }
    }

    const remaining = participants.filter(p => p.id !== playerId);

    await persistScores(remaining);
  };

  const addPlayerToExistingCounter = async (player) => {
    if (!compteur?.id) return;
    const { data, error: insertError } = await supabase.from("compteurs_points_joueurs").insert({
      counter_id: compteur.id,
      participant_type: player.type,
      participant_id: String(player.id),
      player_name: player.nom,
      score: 0,
      sort_order: participants.length,
      card_color: randomPlayerColor(
        participants.map(p => p.card_color).filter(Boolean)
      ),
      is_winner: false,
    }).select("*").single();
    if (insertError) return setError(insertError.message);
    await persistScores([...participants, data]);
    setParticipantSearch("");
    setError("");
  };

  const addGuestToExistingCounter = async () => {
    const name = newPlayerName.trim();
    if (!name || !compteur?.id) return;
    if (participants.some(
      p => p.player_name.toLocaleLowerCase("fr") === name.toLocaleLowerCase("fr")
    )) {
      return setError("Ce joueur est déjà dans la partie.");
    }
    const { data, error: insertError } = await supabase.from("compteurs_points_joueurs").insert({
      counter_id: compteur.id,
      participant_type: "new",
      participant_id: null,
      player_name: name,
      score: 0,
      sort_order: participants.length,
      card_color: randomPlayerColor(
        participants.map(p => p.card_color).filter(Boolean)
      ),
      is_winner: false,
    }).select("*").single();
    if (insertError) return setError(insertError.message);
    await persistScores([...participants, data]);
    setNewPlayerName("");
    setError("");
  };

  const archiveCounter = async () => {
    if (!compteur || saving) return;

    if (!canManageCounter) {
      setError("Vous n'avez pas les droits pour archiver ce compteur.");
      return;
    }

    if (!participants.length) {
      setError("Impossible d'archiver une partie sans participant.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      let partieId = compteur.partie_id;
      if (!partieId) {
        const { data: party, error: partyError } = await supabase.from("parties").insert({
          jeu_id: compteur.jeu_id,
          date_partie: archiveDate || compteur.date_partie,
          heure_partie: archiveTime || compteur.heure_partie,
          lieu: compteur.lieu,
          nom: `${compteur.game_name} ${dateLocale(archiveDate || compteur.date_partie)}`,
          utilisateur_id: currentUser.id,
          max_joueurs: compteur.jeu_id ? (jeux.find(j => String(j.id) === String(compteur.jeu_id))?.max_joueurs || null) : null,
          description: "Partie créée depuis le compteur de points"
        }).select("id").single();
        if (partyError) throw partyError;
        partieId = party.id;
        // Associer immédiatement la partie au compteur.
        // Cela évite de créer une deuxième partie en cas de nouvel essai.
        const { error: linkError } = await supabase
          .from("compteurs_points")
          .update({
            partie_id: partieId,
            updated_at: new Date().toISOString()
          })
          .eq("id", compteur.id);

        if (linkError) throw linkError;

        setCompteur(prev => ({
          ...prev,
          partie_id: partieId
        }));
      }

      const { ranks } = getPlayerRanking(participants);

      for (const p of participants) {
        let inscriptionId = p.inscription_id;
        if (!inscriptionId) {
          let rpcName;
          let args;
          if (p.participant_type === "user") {
            rpcName = "ajouter_utilisateur_partie";
            args = { p_partie_id: partieId, p_utilisateur_id: p.participant_id };
          } else if (p.participant_type === "player") {
            rpcName = "ajouter_joueur_existant_partie";
            args = { p_partie_id: partieId, p_joueur_id: Number(p.participant_id) };
          } else {
            rpcName = "ajouter_joueur_partie";
            args = { p_partie_id: partieId, p_nom: p.player_name };
          }
          const { data: newId, error: rpcError } = await supabase.rpc(rpcName, args);
          if (rpcError) throw rpcError;
          inscriptionId = newId;
        }
        const { error: scoreError } = await supabase.from("inscriptions").update({
          score: Number(p.score) || 0,
          rank: p.is_winner ? 1 : ranks.get(p.id)
        }).eq("id", inscriptionId);
        if (scoreError) throw scoreError;
      }

      const { error: closeError } = await supabase.from("compteurs_points").update({ status: "archived", partie_id: partieId, updated_at: new Date().toISOString() }).eq("id", compteur.id);
      if (closeError) throw closeError;
      await fetchCompteurs();
      setCompteur(null);
      setParticipants([]);
      navigate("/compteur-points");
    } catch (e) {
      console.error(e);
      setError(e.message || "L'archivage a échoué.");
    } finally {
      setSaving(false);
    }
  };

  const deleteCounter = async () => {
    if (!compteur?.id || saving) return;

    if (!canManageCounter) {
      setError("Vous n'avez pas les droits pour supprimer ce compteur.");
      return;
    }

    const confirmed = window.confirm(
      `Voulez-vous vraiment supprimer le compteur "${compteur.game_name}" ?\n\nCette action supprimera également les scores enregistrés dans ce compteur. Elle ne supprimera pas la partie éventuellement associée.`
    );

    if (!confirmed) return;

    setSaving(true);
    setError("");

    try {
      // Supprimer d'abord les participants du compteur
      const { error: playersError } = await supabase
        .from("compteurs_points_joueurs")
        .delete()
        .eq("counter_id", compteur.id);

      if (playersError) throw playersError;

      // Supprimer ensuite le compteur
      const { error: counterError } = await supabase
        .from("compteurs_points")
        .delete()
        .eq("id", compteur.id);

      if (counterError) throw counterError;

      await fetchCompteurs();

      setCompteur(null);
      setParticipants([]);
      setShowParticipantsModal(false);

      navigate("/compteur-points");
    } catch (e) {
      console.error(e);
      setError(e.message || "Impossible de supprimer le compteur.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="min-h-[50vh] flex items-center justify-center text-gray-500"><Loader2 className="animate-spin mr-2" /> Chargement du compteur…</div>;
  }

  if (compteur) {
    return (
      <div className="max-w-[1500px] mx-auto py-5">
        <div className="rounded-[2rem] overflow-hidden bg-gradient-to-br from-purple-950 via-purple-900 to-indigo-950 text-white shadow-xl">
          <div className="p-5 md:p-7 flex flex-col md:flex-row md:items-center gap-4 justify-between">
            <div className="min-w-0 flex items-center gap-3">
              {compteur.couverture_url && (
                <img
                  src={compteur.couverture_url}
                  alt=""
                  className="w-12 h-16 md:w-14 md:h-[72px] rounded-lg object-cover shadow-lg border border-white/20 flex-shrink-0"
                />
              )}

              <div className="min-w-0">
                <button onClick={() => navigate("/compteur-points")} className="inline-flex items-center gap-2 text-purple-200 hover:text-white text-sm mb-3"><ArrowLeft size={16}/> Tous les compteurs</button>
                <p className="text-purple-200 text-xs uppercase tracking-widest font-bold">Compteur de points en cours</p>
                <h1 className="text-3xl md:text-4xl font-black mt-1">{compteur.game_name}</h1>
                <div className="flex flex-wrap gap-3 mt-3 text-sm text-purple-100">
                  <span className="inline-flex items-center gap-1.5"><MapPin size={15}/>{compteur.lieu}</span>
                  <span className="inline-flex items-center gap-1.5"><CalendarDays size={15}/>{dateLocale(compteur.date_partie)}</span>
                  <span className="inline-flex items-center gap-1.5"><Clock3 size={15}/>{String(compteur.heure_partie || "").slice(0,5)}</span>
                  <span className="inline-flex items-center gap-1.5">
                    <Users size={15}/>
                    {participants.length} participant{participants.length > 1 ? "s" : ""}
                  </span>
                </div>
              </div>
            </div>
            <div className="flex flex-row items-center gap-2 w-full md:w-auto">

              {/* Gérer les joueurs */}
              <button
                onClick={() => setShowParticipantsModal(true)}
                disabled={saving}
                title="Gérer les joueurs"
                aria-label="Gérer les joueurs"
                className="flex-1 md:flex-none inline-flex items-center justify-center gap-2 rounded-xl border border-white/30 bg-white/10 text-white px-3 sm:px-5 py-3 font-bold hover:bg-white/20 transition disabled:opacity-50"
              >
                <Users size={19}/>
                <span className="hidden sm:inline">Gérer les joueurs</span>
              </button>

              {/* Supprimer le compteur : réservé aux personnes autorisées */}
              {canManageCounter && (
                <button
                  onClick={deleteCounter}
                  disabled={saving}
                  title="Supprimer le compteur"
                  aria-label="Supprimer le compteur"
                  className="flex-1 md:flex-none inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 hover:bg-red-700 text-white px-3 sm:px-5 py-3 font-bold transition disabled:opacity-50"
                >
                  <X size={19}/>
                  <span className="hidden sm:inline">Supprimer</span>
                </button>
              )}

              {/* Terminer et archiver : réservé aux personnes autorisées */}
              {canManageCounter && (
                <button
                  onClick={() => {
                    setArchiveDate(nowDate());
                    setArchiveTime(nowTime());
                    setShowArchiveConfirm(true);
                  }}
                  disabled={saving}
                  title="Terminer et archiver"
                  aria-label="Terminer et archiver"
                  className="flex-1 md:flex-none inline-flex items-center justify-center gap-2 rounded-xl bg-green-500 hover:bg-green-600 text-indigo-950 px-3 sm:px-5 py-3 font-black shadow-lg hover:-translate-y-0.5 transition disabled:opacity-50"
                >
                  <Archive size={19}/>
                  <span className="hidden sm:inline">
                    {saving ? "Archivage…" : "Terminer et archiver"}
                  </span>
                </button>
              )}

            </div>
          </div>
        </div>

        {error && <div className="mt-4 rounded-xl bg-red-50 border border-red-200 text-red-700 p-3 text-sm">{error}</div>}

        {showArchiveConfirm && canManageCounter && (
          <div className="fixed inset-0 z-[120] bg-black/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
            <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-3xl bg-white shadow-2xl">

              <div className="bg-gradient-to-br from-purple-950 via-indigo-900 to-indigo-950 text-white p-6 rounded-t-3xl text-center">
                <div className="w-16 h-16 rounded-2xl bg-yellow-400 text-yellow-950 flex items-center justify-center mx-auto shadow-lg">
                  <Trophy size={34} />
                </div>

                <h2 className="text-2xl sm:text-3xl font-black mt-4">
                  Résultats de la partie
                </h2>

                <p className="text-indigo-200 mt-1">
                  {compteur.game_name}
                </p>

                <p className="text-sm text-indigo-200 mt-2">
                  {participants.length} participant{participants.length > 1 ? "s" : ""}
                </p>
              </div>

              <div className="p-5 sm:p-6">

                {(() => {
                  const { winners, ordered, ranks: rankById } =
                    getPlayerRanking(participants);

                  return (
                    <>
                      {winners.length > 0 && (
                        <div className="mb-5 rounded-2xl border-2 border-yellow-400 bg-gradient-to-r from-yellow-50 to-amber-100 p-4 flex items-center gap-4">
                          <div className="w-14 h-14 rounded-2xl bg-yellow-400 text-yellow-950 flex items-center justify-center flex-shrink-0">
                            <Crown size={30} />
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs uppercase tracking-widest font-black text-yellow-800">
                              Vainqueur désigné
                            </p>
                            <p className="text-xl font-black text-yellow-950 truncate">
                              {winners.map(p => p.player_name).join(", ")}
                            </p>
                            <p className="text-sm text-yellow-800">
                              {winners.map(p => `${Number(p.score) || 0} points`).join(" · ")}
                            </p>
                          </div>
                          <Trophy size={28} className="ml-auto text-yellow-600 flex-shrink-0" />
                        </div>
                      )}

                      <h3 className="font-black text-gray-900 mb-3">
                        Classement des joueurs
                      </h3>

                      <div className="space-y-2">
                        {ordered.map((p) => {
                          const rank = rankById.get(p.id);

                          const medal = rank === 1
                            ? "🥇"
                            : rank === 2
                              ? "🥈"
                              : rank === 3
                                ? "🥉"
                                : "🏅";

                          return (
                            <div
                              key={p.id}
                              className={`flex items-center gap-3 rounded-xl border p-3 ${
                                p.is_winner
                                  ? "border-yellow-300 bg-yellow-50"
                                  : "border-gray-100 bg-gray-50"
                              }`}
                            >
                              <div className="text-2xl w-9 text-center flex-shrink-0">
                                {medal}
                              </div>

                              <div
                                className="w-3 h-10 rounded-full flex-shrink-0"
                                style={{ backgroundColor: p.card_color || "#E5E7EB" }}
                              />

                              <div className="min-w-0 flex-1">
                                <p className="font-black text-gray-900 truncate">
                                  {p.player_name}
                                </p>
                                <p className="text-xs text-gray-500">
                                  {p.is_winner
                                    ? "Vainqueur désigné"
                                    : rank
                                      ? `${rank}${rank === 1 ? "er" : "e"}`
                                      : "Ex æquo"}
                                </p>
                              </div>

                              <div className="text-right flex-shrink-0">
                                <p className="text-xl font-black text-indigo-950 tabular-nums">
                                  {Number(p.score) || 0}
                                </p>
                                <p className="text-[10px] uppercase tracking-wider text-gray-400 font-bold">
                                  points
                                </p>
                              </div>

                              {p.is_winner && (
                                <Trophy size={20} className="text-yellow-500 flex-shrink-0" />
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </>
                  );
                })()}

                {!compteur.partie_id && (
                  <div className="grid grid-cols-2 gap-3 mt-6">
                    <label className="text-sm font-bold text-gray-700">
                      Date
                      <input
                        type="date"
                        value={archiveDate}
                        onChange={e => setArchiveDate(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-gray-200 px-3 py-3 font-normal"
                      />
                    </label>

                    <label className="text-sm font-bold text-gray-700">
                      Heure
                      <input
                        type="time"
                        value={archiveTime}
                        onChange={e => setArchiveTime(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-gray-200 px-3 py-3 font-normal"
                      />
                    </label>
                  </div>
                )}

                <p className="text-xs text-gray-500 mt-4">
                  Vérifiez les résultats avant de confirmer. Les scores et les rangs seront enregistrés dans les archives.
                </p>

                <div className="flex flex-col-reverse sm:flex-row gap-2 mt-5">
                  <button
                    onClick={() => setShowArchiveConfirm(false)}
                    disabled={saving}
                    className="flex-1 rounded-xl border border-gray-200 px-4 py-3 font-bold text-gray-600 hover:bg-gray-50"
                  >
                    Retour au compteur
                  </button>

                  <button
                    onClick={() => {
                      setShowArchiveConfirm(false);
                      archiveCounter();
                    }}
                    disabled={saving || !participants.length || (!compteur.partie_id && (!archiveDate || !archiveTime))}
                    className="flex-1 rounded-xl bg-gradient-to-r from-indigo-700 to-purple-700 text-white px-4 py-3 font-black shadow-lg disabled:opacity-50"
                  >
                    {saving ? "Archivage…" : "Confirmer l'archivage"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}


        {/* MODALE DE GESTION DES JOUEURS */}
        {showParticipantsModal && (
          <div className="fixed inset-0 z-[130] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-3xl bg-white shadow-2xl">

              {/* En-tête */}
              <div className="bg-gradient-to-br from-indigo-950 via-indigo-900 to-purple-950 text-white p-5 rounded-t-3xl">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-xl bg-white/10 flex items-center justify-center">
                      <Users size={22} />
                    </div>
                    <div>
                      <h2 className="text-xl font-black">Gérer les joueurs</h2>
                      <p className="text-sm text-indigo-200">
                        {participants.length} participant{participants.length > 1 ? "s" : ""} dans la partie
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => setShowParticipantsModal(false)}
                    className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center"
                  >
                    <X size={19} />
                  </button>
                </div>
              </div>

              <div className="p-5 space-y-5">

                {/* Joueurs déjà présents */}
                <section className="rounded-2xl border border-gray-200 p-4">
                  <h3 className="font-black text-gray-900 flex items-center gap-2 mb-3">
                    <Users size={18} className="text-indigo-700" />
                    Participants actuels
                  </h3>

                  {participants.length === 0 ? (
                    <p className="text-sm text-gray-500">
                      Aucun joueur dans cette partie.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {participants.map(p => (
                        <div
                          key={p.id}
                          className="flex items-center gap-2 rounded-xl bg-gray-50 px-3 py-2"
                        >
                          {p.participant_type === "user" ? (
                            <UserRound size={17} className="text-indigo-600 flex-shrink-0" />
                          ) : (
                            <UserRoundPlus size={17} className="text-purple-600 flex-shrink-0" />
                          )}

                          <span className="font-semibold text-gray-800 min-w-0 flex-1 truncate">
                            {p.player_name}
                          </span>

                          <div className="flex items-center gap-1 flex-shrink-0">
                            {/* Remettre le score à zéro */}
                            <button
                              onClick={() => resetScore(p.id)}
                              className="w-9 h-9 rounded-lg bg-white hover:bg-indigo-50 text-gray-600 hover:text-indigo-700 flex items-center justify-center"
                              title="Remettre le score à zéro"
                            >
                              <RotateCcw size={17} />
                            </button>

                            {/* Changer la couleur */}
                            <label
                              className="w-9 h-9 rounded-lg bg-white hover:bg-indigo-50 flex items-center justify-center cursor-pointer"
                              title="Choisir la couleur du joueur"
                            >
                              <input
                                type="color"
                                value={p.card_color || "#FFFFFF"}
                                onChange={e => changePlayerColor(p.id, e.target.value)}
                                className="absolute opacity-0 w-0 h-0"
                              />
                              <Palette size={17} className="text-gray-700" />
                            </label>

                            {/* Vainqueur désigné */}
                            <button
                              onClick={() => toggleWinner(p.id)}
                              disabled={saving}
                              className={`w-9 h-9 rounded-lg flex items-center justify-center transition ${
                                p.is_winner
                                  ? "bg-yellow-400 text-yellow-950 ring-2 ring-yellow-500"
                                  : "bg-white text-gray-500 hover:bg-yellow-100 hover:text-yellow-700"
                              }`}
                              title={p.is_winner ? "Retirer le titre de vainqueur" : "Désigner comme vainqueur"}
                            >
                              <Trophy size={17} />
                            </button>

                            {/* Supprimer */}
                            <button
                              onClick={() => removePlayer(p.id)}
                              className="w-9 h-9 rounded-lg text-gray-500 hover:text-red-600 hover:bg-red-50 flex items-center justify-center"
                              title="Retirer ce joueur"
                            >
                              <X size={17} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* Ajouter un joueur existant */}
                <section className="rounded-2xl border border-indigo-100 bg-indigo-50/40 p-4">
                  <h3 className="font-black text-gray-900 flex items-center gap-2 mb-1">
                    <UserRound size={19} className="text-indigo-700" />
                    Ajouter un joueur existant
                  </h3>
                  <p className="text-xs text-gray-500 mb-3">
                    Utilisateurs avec compte ou joueurs sans compte déjà enregistrés.
                  </p>

                  <div className="relative">
                    <Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                    <input
                      value={participantSearch}
                      onChange={e => setParticipantSearch(e.target.value)}
                      placeholder="Rechercher un joueur..."
                      className="w-full rounded-xl border border-gray-200 bg-white pl-10 pr-3 py-3 outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>

                  <div className="mt-2 max-h-48 overflow-y-auto space-y-1">
                    {participantsFiltres.map(p => (
                      <button
                        key={`${p.type}-${p.id}`}
                        onClick={() => addPlayerToExistingCounter(p)}
                        className="w-full flex items-center justify-between gap-3 rounded-xl bg-white border border-transparent hover:border-indigo-200 hover:bg-indigo-50 px-3 py-2.5 text-left"
                      >
                        <span className="flex items-center gap-2 text-sm font-semibold text-gray-800">
                          {p.type === "user" ? (
                            <UserRound size={17} className="text-indigo-600" />
                          ) : (
                            <UserRoundPlus size={17} className="text-purple-600" />
                          )}
                          {p.nom}
                        </span>
                        <Plus size={17} className="text-indigo-600" />
                      </button>
                    ))}

                    {participantsFiltres.length === 0 && (
                      <p className="text-sm text-gray-400 text-center py-3">
                        Aucun joueur disponible.
                      </p>
                    )}
                  </div>
                </section>

                {/* Créer un joueur sans compte */}
                <section className="rounded-2xl border border-purple-100 bg-purple-50/40 p-4">
                  <h3 className="font-black text-gray-900 flex items-center gap-2 mb-1">
                    <UserRoundPlus size={19} className="text-purple-700" />
                    Nouveau joueur sans compte
                  </h3>
                  <p className="text-xs text-gray-500 mb-3">
                    Ajouter une personne qui ne possède pas de compte sur l'application.
                  </p>

                  <div className="flex gap-2">
                    <input
                      value={newPlayerName}
                      onChange={e => setNewPlayerName(e.target.value)}
                      onKeyDown={e => e.key === "Enter" && addGuestToExistingCounter()}
                      placeholder="Nom du joueur"
                      className="min-w-0 flex-1 rounded-xl border border-gray-200 bg-white px-3 py-3 outline-none focus:ring-2 focus:ring-purple-500"
                    />
                    <button
                      onClick={addGuestToExistingCounter}
                      disabled={!newPlayerName.trim()}
                      className="rounded-xl bg-purple-700 hover:bg-purple-800 text-white px-4 font-bold disabled:opacity-40"
                    >
                      <Plus size={19} />
                    </button>
                  </div>
                </section>

                {error && (
                  <div className="rounded-xl bg-red-50 border border-red-200 text-red-700 p-3 text-sm">
                    {error}
                  </div>
                )}

                <button
                  onClick={() => setShowParticipantsModal(false)}
                  className="w-full rounded-xl bg-gradient-to-r from-indigo-700 to-purple-700 text-white px-5 py-3 font-black shadow-lg hover:opacity-90"
                >
                  Terminer
                </button>
              </div>
            </div>
          </div>
        )}

        
        <div className={`grid ${
          participants.length >= 6
            ? "grid-cols-1 gap-1.5"
            : participants.length >= 3
              ? "grid-cols-2 sm:grid-cols-2 xl:grid-cols-3 gap-2 sm:gap-4"
              : "grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4"
        } mt-4`}>
          {getPlayerRanking(participants).ordered.map((p, index) => {
            const compact = participants.length >= 3;
            const inlineMode = participants.length >= 6;

            return (
              <div
                key={p.id}
                className={`relative border shadow-sm flex flex-col transition-all duration-300 ${
                  p.is_first_player
                    ? ""
                    : ""
                } ${
                  compact
                    ? "rounded-2xl sm:rounded-3xl p-2 sm:p-5"
                    : "rounded-3xl p-5"
                }`}
                style={{
                  backgroundColor: p.card_color || "#FFFFFF",
                  borderColor: p.card_color || "#E5E7EB",
                }}
              >
                
                {/* NOM DU JOUEUR ET COMMANDES */}
                <div className={`flex items-center ${
                  inlineMode ? "gap-2 min-w-0" : "justify-between"
                }`}>
                  <div className={`min-w-0 ${
                    inlineMode ? "flex items-center gap-2 flex-1" : "flex-1"
                  }`}>
                    <div className={`flex flex-wrap items-center gap-1.5 ${
                      inlineMode ? "flex-shrink-0" : "mt-1"
                    }`}>
                      <span className="inline-flex items-center justify-center h-6 min-w-8 px-2 rounded-full bg-blue-500 text-white text-xs font-black">
                        {`J${index + 1}`}
                      </span>

                      {p.is_first_player && (
                        <span
                          title="Premier joueur"
                          className="inline-flex items-center justify-center h-6 w-8 rounded-full bg-green-400 text-green-950"
                        >
                          <Dices size={14} />
                        </span>
                      )}

                      {p.is_winner && (
                        <span
                          title="Vainqueur désigné"
                          className="inline-flex items-center justify-center h-6 w-8 rounded-full bg-yellow-400 text-yellow-950"
                        >
                          <Crown size={14} />
                        </span>
                      )}
                    </div>

                    <h3 className={`font-black text-gray-900 truncate ${
                      inlineMode
                        ? "text-sm sm:text-base flex-1 min-w-0"
                        : compact
                          ? "text-base sm:text-2xl mt-1"
                          : "text-2xl sm:text-3xl mt-1"
                    }`}>
                      {p.player_name}
                    </h3>
                  </div>

                  {inlineMode && (
                    <div className="flex items-center gap-1 flex-shrink-0">
                      {/* AJOUT / RETRAIT DE POINTS PERSONNALISÉS */}
                      <div className={`flex gap-1 sm:gap-2 ${
                        compact ? "mt-1 sm:mt-4" : "mt-4"
                      }`}>
                        <input
                          type="number"
                          min="0"
                          value={customPoints[p.id] ?? "0"}
                          onChange={e => setCustomPoints(prev => ({
                            ...prev,
                            [p.id]: e.target.value
                          }))}
                          placeholder="Valeur"
                          className={`min-w-0 rounded-lg sm:rounded-xl border border-gray-300/50 bg-white/70 text-center font-bold text-gray-800 outline-none focus:ring-2 focus:ring-indigo-400 ${
                            compact
                              ? "w-10 sm:w-12 px-1 py-1.5 sm:px-2 sm:py-2 text-sm sm:text-base"
                              : "w-full px-3 py-2"
                          }`}
                          aria-label={`Nombre de points à modifier pour ${p.player_name}`}
                        />

                        <button
                          onClick={() => {
                            const value = Number(customPoints[p.id] ?? 0);
                            if (Number.isFinite(value) && value > 0) {
                              changeScore(p.id, value);
                              setCustomPoints(prev => ({ ...prev, [p.id]: "0" }));
                            }
                          }}
                          disabled={
                            !Number.isFinite(Number(customPoints[p.id] ?? 0)) ||
                            Number(customPoints[p.id] ?? 0) <= 0
                          }
                          className={`rounded-lg sm:rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold disabled:opacity-40 ${
                            compact
                              ? "px-2 sm:px-3 py-1.5 sm:py-2 text-sm sm:text-base"
                              : "flex-1 px-3 py-2 text-sm"
                          }`}
                          aria-label={`Ajouter des points à ${p.player_name}`}
                        >
                          +
                        </button>

                        <button
                          onClick={() => {
                            const value = Number(customPoints[p.id] ?? 0);
                            if (Number.isFinite(value) && value > 0) {
                              changeScore(p.id, -value);
                              setCustomPoints(prev => ({ ...prev, [p.id]: "0" }));
                            }
                          }}
                          disabled={
                            !Number.isFinite(Number(customPoints[p.id] ?? 0)) ||
                            Number(customPoints[p.id] ?? 0) <= 0
                          }
                          className={`rounded-lg sm:rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold disabled:opacity-40 ${
                            compact
                              ? "px-2 sm:px-3 py-1.5 sm:py-2 text-sm sm:text-base"
                              : "flex-1 px-3 py-2 text-sm"
                          }`}
                          aria-label={`Retirer des points à ${p.player_name}`}
                        >
                          −
                        </button>
                      </div>
                    </div>
                  )}
                </div>


                {/* SCORE ET BOUTONS + / - */}
                <div className={`flex items-center justify-center ${
                  inlineMode
                    ? "gap-1 my-0 flex-shrink-0"
                    : compact
                      ? "gap-1 sm:gap-3 my-2 sm:my-5"
                      : "gap-3 my-5"
                }`}>
                  <button
                    onClick={() => changeScore(p.id, -1)}
                    className={`rounded-xl bg-white/80 hover:bg-white text-gray-800 flex items-center justify-center shadow-sm active:scale-95 flex-shrink-0 ${
                      inlineMode
                      ? "w-7 h-7 sm:w-10 sm:h-10 sm:rounded-xl"
                      : compact
                        ? "w-8 h-8 sm:w-14 sm:h-14 sm:rounded-2xl"
                        : "w-14 h-14 rounded-2xl"
                    }`}
                    aria-label={`Retirer un point à ${p.player_name}`}
                  >
                    <Minus size={compact ? 17 : 24} />
                  </button>

                  <input
                    type="number"
                    value={p.score}
                    onChange={e => editScore(p.id, e.target.value)}
                    onBlur={() => validateScore(p.id)}
                    onKeyDown={e => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        e.currentTarget.blur();
                      }
                    }}
                    className={`min-w-0 text-center font-black tabular-nums text-gray-900 border-0 border-b-2 border-gray-400/40 focus:border-indigo-500 focus:outline-none bg-transparent ${
                      inlineMode
                      ? "w-12 text-xl"
                      : compact
                        ? "w-full text-2xl sm:text-5xl py-1 sm:py-2"
                        : "w-36 text-5xl py-2"
                    }`}
                    aria-label={`Score de ${p.player_name}`}
                  />

                  <button
                    onClick={() => changeScore(p.id, 1)}
                    className={`rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white flex items-center justify-center shadow-sm active:scale-95 flex-shrink-0 ${
                      inlineMode
                      ? "w-7 h-7 sm:w-10 sm:h-10 sm:rounded-xl"
                      : compact
                        ? "w-8 h-8 sm:w-14 sm:h-14 sm:rounded-2xl"
                        : "w-14 h-14 rounded-2xl"
                    }`}
                    aria-label={`Ajouter un point à ${p.player_name}`}
                  >
                    <Plus size={compact ? 17 : 24} />
                  </button>
                </div>

                {/* AJOUT / RETRAIT DE POINTS PERSONNALISÉS */}
                {!inlineMode && (
                  <div className={`flex gap-1 sm:gap-2 ${
                    compact ? "mt-1 sm:mt-4" : "mt-4"
                  }`}>
                    <input
                      type="number"
                      min="0"
                      value={customPoints[p.id] ?? "0"}
                      onChange={e => setCustomPoints(prev => ({
                        ...prev,
                        [p.id]: e.target.value
                      }))}
                      placeholder="Valeur"
                      className={`min-w-0 w-full rounded-lg sm:rounded-xl border border-gray-300/50 bg-white/70 text-center font-bold text-gray-800 outline-none focus:ring-2 focus:ring-indigo-400 ${
                        compact
                          ? "px-1 py-1.5 sm:px-3 sm:py-2 text-sm sm:text-base"
                          : "px-3 py-2"
                      }`}
                      aria-label={`Nombre de points à modifier pour ${p.player_name}`}
                    />

                    <button
                      onClick={() => {
                        const value = Number(customPoints[p.id] ?? 0);
                        if (Number.isFinite(value) && value > 0) {
                          changeScore(p.id, value);
                          setCustomPoints(prev => ({ ...prev, [p.id]: "0" }));
                        }
                      }}
                      disabled={
                        !Number.isFinite(Number(customPoints[p.id] ?? 0)) ||
                        Number(customPoints[p.id] ?? 0) <= 0
                      }
                      className={`rounded-lg sm:rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold disabled:opacity-40 ${
                        compact
                          ? "px-2 sm:px-3 py-1.5 sm:py-2 text-sm sm:text-base"
                          : "flex-1 px-3 py-2 text-sm"
                      }`}
                      aria-label={`Ajouter des points à ${p.player_name}`}
                    >
                      +
                    </button>

                    <button
                      onClick={() => {
                        const value = Number(customPoints[p.id] ?? 0);
                        if (Number.isFinite(value) && value > 0) {
                          changeScore(p.id, -value);
                          setCustomPoints(prev => ({ ...prev, [p.id]: "0" }));
                        }
                      }}
                      disabled={
                        !Number.isFinite(Number(customPoints[p.id] ?? 0)) ||
                        Number(customPoints[p.id] ?? 0) <= 0
                      }
                      className={`rounded-lg sm:rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold disabled:opacity-40 ${
                        compact
                          ? "px-2 sm:px-3 py-1.5 sm:py-2 text-sm sm:text-base"
                          : "flex-1 px-3 py-2 text-sm"
                      }`}
                      aria-label={`Retirer des points à ${p.player_name}`}
                    >
                      −
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>

      </div>
    );
  }

  return (
    <div className="max-w-[1400px] mx-auto py-5">
      <div className="rounded-[2rem] overflow-hidden bg-gradient-to-br from-purple-950 via-purple-900 to-indigo-950 text-white shadow-xl">
        <div className="p-6 md:p-9 flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div><div className="inline-flex items-center gap-2 text-purple-200 text-xs font-bold tracking-widest uppercase"><Trophy size={15}/> Outils de jeu</div><h1 className="text-3xl md:text-4xl font-black mt-2">Compteur de points</h1><p className="text-purple-100 mt-2">Suivez les scores de vos joueurs en direct.</p></div>
          <button onClick={() => { resetCreation(); setShowCreation(true); }} className="inline-flex items-center justify-center gap-2 rounded-xl bg-white text-indigo-950 px-5 py-3 font-black shadow-lg hover:-translate-y-0.5 transition"><Plus size={19}/> Créer un compteur de points</button>
        </div>
      </div>

      {error && <div className="mt-4 rounded-xl bg-red-50 border border-red-200 text-red-700 p-3 text-sm">{error}</div>}

      {showCreation ? (
        <div className="mt-6 bg-white rounded-3xl border border-gray-200 shadow-sm p-5 md:p-7">
          <div className="flex items-center justify-between gap-3 mb-5"><div><h2 className="text-2xl font-black text-gray-900">Nouveau compteur</h2><p className="text-sm text-gray-500 mt-1">Reprenez une partie passée sans scores ou démarrez avec un jeu.</p></div><button onClick={() => setShowCreation(false)} className="w-10 h-10 rounded-xl bg-gray-100 text-gray-500 hover:bg-gray-200 flex items-center justify-center"><X size={19}/></button></div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            <section className="rounded-2xl border border-purple-100 bg-purple-50/50 p-4">
              <div className="font-black text-gray-900 flex items-center gap-2 mb-3"><Archive size={18} className="text-purple-700"/> Reprendre une partie archivée</div>
              <input value={archiveSearch} onChange={e => setArchiveSearch(e.target.value)} placeholder="Rechercher une partie ou un jeu…" className="w-full rounded-xl border border-gray-200 bg-white px-3 py-3 outline-none focus:ring-2 focus:ring-purple-500" />
              <div className="mt-2 max-h-56 overflow-y-auto space-y-1">
                {archivesFiltrees.map(p => <button key={p.id} onClick={() => selectArchivedParty(p)} className={`w-full rounded-xl p-3 text-left border transition ${selectedArchive?.id === p.id ? "bg-purple-100 border-purple-300" : "bg-white border-transparent hover:border-purple-200"}`}><div className="font-bold text-gray-900">{p.jeux?.nom || p.nom || "Partie"}</div><div className="text-xs text-gray-500 mt-1">{dateLocale(p.date_partie)} · {p.lieu || "Lieu non renseigné"}</div></button>)}
                {archivesFiltrees.length === 0 && <p className="text-sm text-gray-500 py-3">Aucune partie archivée sans scores trouvée.</p>}
              </div>
              {selectedArchive && <button onClick={() => { setSelectedArchive(null); setSelectedGame(null); setGameSearch(""); setParticipants([]); }} className="mt-2 text-sm font-semibold text-purple-700 hover:underline">Annuler la sélection de cette partie</button>}
            </section>

            <section className="rounded-2xl border border-gray-200 p-4">
              <div className="font-black text-gray-900 flex items-center gap-2 mb-3"><Dices size={18} className="text-indigo-700"/> Ou choisir directement un jeu</div>
              <div className="relative">
                <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"/><input value={gameSearch} onFocus={() => setGameDropdownOpen(true)} onChange={e => { setGameSearch(e.target.value); setSelectedGame(null); setSelectedArchive(null); setGameDropdownOpen(true); }} placeholder="Tapez le nom du jeu…" className="w-full rounded-xl border border-gray-200 bg-gray-50 pl-10 pr-3 py-3 outline-none focus:ring-2 focus:ring-indigo-500" />
                {gameDropdownOpen && !selectedArchive && <div className="absolute z-20 top-full left-0 right-0 mt-1 bg-white border border-gray-200 rounded-xl shadow-xl max-h-56 overflow-y-auto">{jeuxFiltres.map(g => <button key={g.id} onClick={() => { setSelectedGame(g); setGameSearch(g.nom); setGameDropdownOpen(false); }} className="w-full text-left px-3 py-2.5 hover:bg-indigo-50 font-semibold text-gray-800">{g.nom}</button>)}{jeuxFiltres.length === 0 && <p className="p-3 text-sm text-gray-400">Aucun jeu correspondant.</p>}</div>}
              </div>
              {selectedGame && <div className="mt-3 flex items-center gap-3 rounded-xl bg-indigo-50 p-3">{selectedGame.couverture_url && <img src={selectedGame.couverture_url} alt="" className="w-12 h-12 object-contain"/>}<div className="font-bold text-indigo-950">{selectedGame.nom}</div><Check size={18} className="ml-auto text-green-600"/></div>}
            </section>
          </div>

          {(selectedArchive || selectedGame) && <>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mt-5">
              <label className="text-sm font-bold text-gray-700">Lieu<select value={selectedLieu} onChange={e => setSelectedLieu(e.target.value)} className="mt-1 w-full rounded-xl border border-gray-200 bg-white px-3 py-3 font-normal"><option value={LIEU_DEFAUT}>{LIEU_DEFAUT}</option>{lieux.filter(l => l !== LIEU_DEFAUT).map(l => <option key={l} value={l}>{l}</option>)}<option value="__autre__">Autre lieu…</option></select></label>
              {selectedLieu === "__autre__" && <label className="text-sm font-bold text-gray-700">Préciser le lieu<input value={customLieu} onChange={e => setCustomLieu(e.target.value)} placeholder="Nom du lieu" className="mt-1 w-full rounded-xl border border-gray-200 px-3 py-3 font-normal"/></label>}
              <label className="text-sm font-bold text-gray-700">Date de la partie<input type="date" value={datePartie} onChange={e => setDatePartie(e.target.value)} className="mt-1 w-full rounded-xl border border-gray-200 px-3 py-3 font-normal"/></label>
              <label className="text-sm font-bold text-gray-700">Heure de la partie<input type="time" value={heurePartie} onChange={e => setHeurePartie(e.target.value)} className="mt-1 w-full rounded-xl border border-gray-200 px-3 py-3 font-normal"/></label>
            </div>

            <div className="mt-6 border-t border-gray-100 pt-5">
              <div className="flex items-center justify-between gap-3"><div><h3 className="text-lg font-black text-gray-900">Participants</h3><p className="text-sm text-gray-500">{participants.length} joueur{participants.length > 1 ? "s" : ""} sélectionné{participants.length > 1 ? "s" : ""}</p></div></div>
              {participants.length > 0 && (
                <div className="flex flex-wrap gap-2 mt-3">
                  {participants.map((p, index) => (
                    <div
                      key={`${p.participant_type}-${p.participant_id ?? p.player_name}-${index}`}
                      className="flex items-center gap-2 rounded-xl border border-black/10 px-3 py-2"
                    >
                      {p.participant_type === "user" ? (
                        <UserRound size={17} className="text-indigo-600 flex-shrink-0" />
                      ) : (
                        <UserRoundPlus size={17} className="text-purple-600 flex-shrink-0" />
                      )}

                      <span className="font-semibold text-gray-800 truncate">
                        {p.player_name}
                      </span>

                      <button
                        onClick={() => setParticipants(prev => prev.filter((_, i) => i !== index))}
                        className="ml-auto w-8 h-8 rounded-lg text-gray-400 hover:text-red-600 hover:bg-white flex items-center justify-center"
                        title="Retirer ce joueur"
                      >
                        <X size={17} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mt-4">
                <div><input value={participantSearch} onChange={e => setParticipantSearch(e.target.value)} placeholder="Rechercher un utilisateur ou joueur existant…" className="w-full rounded-xl border border-gray-200 px-3 py-3 outline-none focus:ring-2 focus:ring-purple-500"/><div className="mt-1 max-h-44 overflow-y-auto">{participantsFiltres.map(p => <button key={`${p.type}-${p.id}`} onClick={() => addParticipant(p)} className="w-full flex justify-between px-3 py-2 text-left rounded-lg hover:bg-purple-50"><span className="flex items-center gap-2 text-sm font-semibold text-gray-800">
                    {p.type === "user" ? (
                      <UserRound size={17} className="text-indigo-600 flex-shrink-0" />
                    ) : (
                      <UserRoundPlus size={17} className="text-purple-600 flex-shrink-0" />
                    )}
                    {p.nom}
                  </span><Plus size={16} className="text-purple-600"/></button>)}</div></div>
                <div><div className="flex gap-2"><input value={newPlayerName} onChange={e => setNewPlayerName(e.target.value)} onKeyDown={e => e.key === "Enter" && createGuest()} placeholder="Nom d'un nouveau joueur sans compte" className="min-w-0 flex-1 rounded-xl border border-gray-200 px-3 py-3"/><button onClick={createGuest} disabled={!newPlayerName.trim()} className="rounded-xl bg-purple-700 text-white px-4 font-bold disabled:opacity-40"><Plus size={18}/></button></div><p className="text-xs text-gray-400 mt-2">Le joueur sera créé dans la base lors de l'archivage de la partie.</p></div>
              </div>
            </div>
            <div className="mt-6 flex flex-col-reverse sm:flex-row justify-end gap-3">
              <button
                onClick={() => setShowCreation(false)}
                className="rounded-xl border border-gray-200 px-5 py-3 font-bold text-gray-600"
              >
                Annuler
              </button>

              <button
                onClick={() => saveNewCounter(false)}
                disabled={saving || !participants.length}
                className="rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white px-5 py-3 font-black shadow-lg disabled:opacity-50"
              >
                {saving ? "Création…" : "Créer le compteur"}
              </button>

              <button
                onClick={() => saveNewCounter(true)}
                disabled={saving || !participants.length}
                className="rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white px-5 py-3 font-black shadow-lg disabled:opacity-50"
              >
                {saving ? "Création…" : "🎲 Créer et choisir le premier joueur"}
              </button>
            </div>
          </>}
        </div>
      ) : (
        <div className="mt-6">
          <div className="flex items-center justify-between gap-3 mb-3"><h2 className="text-xl font-black text-gray-900">Compteurs en cours</h2><span className="text-sm text-gray-500">{compteurs.length} actif{compteurs.length > 1 ? "s" : ""}</span></div>
          {compteurs.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-gray-300 bg-white p-10 text-center">
              <div className="w-14 h-14 rounded-2xl bg-purple-100 text-purple-700 flex items-center justify-center mx-auto">
                <Trophy size={26}/>
              </div>
              <h3 className="mt-4 text-lg font-black text-gray-900">
                Aucun compteur en cours
              </h3>
              <p className="text-sm text-gray-500 mt-1">
                Créez un compteur pour commencer à suivre les scores.
              </p>
              <button
                onClick={() => {
                  resetCreation();
                  setShowCreation(true);
                }}
                className="mt-4 rounded-xl bg-purple-700 text-white px-5 py-3 font-bold"
              >
                Créer un compteur de points
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
              {compteurs.map(c => {
                const couverture = jeux.find(
                  j => String(j.id) === String(c.jeu_id)
                )?.couverture_url;

                return (
                  <button
                    key={c.id}
                    onClick={() => navigate(`/compteur-points?id=${c.id}`)}
                    className="text-left bg-white rounded-2xl border border-gray-200 p-4 shadow-sm hover:shadow-lg hover:border-purple-300 transition"
                  >
                    <div className="flex items-center gap-4">
                      <div className="w-20 h-24 flex-shrink-0 rounded-xl overflow-hidden bg-purple-50">
                        {couverture ? (
                          <img
                            src={couverture}
                            alt={c.game_name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-purple-300">
                            <Dices size={30}/>
                          </div>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between">
                          <span className="text-xs uppercase tracking-widest text-purple-600 font-black">
                            En cours
                          </span>
                          <ChevronDown
                            size={18}
                            className="-rotate-90 text-gray-400"
                          />
                        </div>

                        <h3 className="text-lg font-black text-gray-900 mt-2 truncate">
                          {c.game_name}
                        </h3>

                        <div className="text-sm text-gray-500 mt-2 space-y-1">
                          <div className="flex items-center gap-2">
                            <MapPin size={14}/>
                            <span className="truncate">{c.lieu}</span>
                          </div>

                          <div className="flex items-center gap-2">
                            <CalendarDays size={14}/>
                            {dateLocale(c.date_partie)}
                          </div>
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          <div className="mt-6">
            <Link
              to="/outils"
              className="inline-flex items-center gap-2 text-sm font-semibold text-gray-500 hover:text-purple-700"
            >
              <ArrowLeft size={16}/>
              Retour aux outils
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}