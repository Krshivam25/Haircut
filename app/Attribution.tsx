/**
 * Minimal data credit. CoinGecko's API terms and the Long Tail hackathon rules both
 * require CoinGecko attribution wherever its data is shown, so keep at least this.
 */
export default function Attribution() {
  return (
    <footer className="mt-auto px-1 pt-6 text-center text-[10px] text-white/25">
      <a
        className="hover:text-white/60"
        href="https://www.coingecko.com/en/api?utm_source=haircut&utm_medium=referral"
        target="_blank"
        rel="noreferrer"
      >
        Data by CoinGecko
      </a>
    </footer>
  );
}
