// Confirmation intégrée — pas de window.confirm, bloquant et peu lisible en PWA.

interface Props {
  titre: string;
  message: string;
  confirmer: string;
  annuler?: string;
  danger?: boolean;
  onConfirmer: () => void;
  onAnnuler: () => void;
}

export function Dialogue({ titre, message, confirmer, annuler = 'Continuer la saisie', danger, onConfirmer, onAnnuler }: Props) {
  return (
    <div className="dlg" role="dialog" aria-modal="true" aria-label={titre} onClick={onAnnuler}>
      <div className="dlg-c" onClick={(e) => e.stopPropagation()}>
        <div className="dlg-t">{titre}</div>
        <div className="dlg-m">{message}</div>
        <div className="dlg-a">
          <button className="btn bp" style={danger ? { background: 'var(--alerte)', boxShadow: 'none' } : undefined} onClick={onConfirmer}>{confirmer}</button>
          <button className="btn bs" onClick={onAnnuler}>{annuler}</button>
        </div>
      </div>
    </div>
  );
}
