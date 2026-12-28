/** Reicht ein im Schnellmenü aufgenommenes Foto genau einmal an die Auswertung weiter. */
let waiting: File | undefined;
export const putPhoto = (f: File) => { waiting = f; };
export const takePhoto = () => {
  const f = waiting;
  waiting = undefined;
  return f;
};
