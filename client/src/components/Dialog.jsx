/* Centered modal sticker used for report / block / friend / game invite. */
export default function Dialog({ children }) {
  return <div className="scrim"><div className="card">{children}</div></div>;
}
