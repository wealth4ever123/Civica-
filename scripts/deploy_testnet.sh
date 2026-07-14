#!/usr/bin/env bash
# =============================================================================
# scripts/deploy_testnet.sh
# Civica DAO — Testnet Deployment Script
#
# Usage:
#   chmod +x scripts/deploy_testnet.sh
#   ./scripts/deploy_testnet.sh
#
# Prerequisites:
#   - Rust + cargo installed (https://rustup.rs)
#   - soroban-cli installed: cargo install --locked soroban-cli
#   - stellar-cli >= 0.9 (soroban-cli includes stellar)
#   - A funded testnet keypair (set ADMIN_SECRET below or in .env)
#
# Environment variables (override via .env or shell export):
#   ADMIN_SECRET      — Admin account secret key (Stellar S...)
#   INITIAL_SUPPLY    — Governance token supply (default: 1_000_000)
#   QUORUM            — Minimum for_votes to pass a proposal (default: 1000)
#   VOTING_PERIOD     — Seconds for voting window (default: 86400 = 1 day)
#   TIMELOCK_DELAY    — Seconds timelock after voting ends (default: 3600 = 1h)
#   NETWORK           — testnet | mainnet (default: testnet)
#   RPC_URL           — Override RPC endpoint
# =============================================================================

set -euo pipefail

# ── Colours ──────────────────────────────────────────────────────────────────
RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'; CYAN='\033[0;36m'; NC='\033[0m'

info()    { echo -e "${CYAN}[INFO]${NC}  $*"; }
success() { echo -e "${GREEN}[OK]${NC}    $*"; }
warn()    { echo -e "${YELLOW}[WARN]${NC}  $*"; }
error()   { echo -e "${RED}[ERROR]${NC} $*" >&2; exit 1; }

# ── Load .env if present ─────────────────────────────────────────────────────
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"

if [[ -f "${ROOT_DIR}/.env" ]]; then
    info "Loading .env from ${ROOT_DIR}/.env"
    # shellcheck disable=SC1090
    set -o allexport; source "${ROOT_DIR}/.env"; set +o allexport
fi

# ── Defaults ─────────────────────────────────────────────────────────────────
NETWORK="${NETWORK:-testnet}"
INITIAL_SUPPLY="${INITIAL_SUPPLY:-1000000}"
QUORUM="${QUORUM:-1000}"
VOTING_PERIOD="${VOTING_PERIOD:-86400}"
TIMELOCK_DELAY="${TIMELOCK_DELAY:-3600}"

case "${NETWORK}" in
    testnet)
        RPC_URL="${RPC_URL:-https://soroban-testnet.stellar.org}"
        NETWORK_PASSPHRASE="Test SDF Network ; September 2015"
        ;;
    mainnet)
        RPC_URL="${RPC_URL:-https://soroban-mainnet.stellar.org}"
        NETWORK_PASSPHRASE="Public Global Stellar Network ; September 2015"
        warn "Deploying to MAINNET — proceed carefully!"
        ;;
    *)
        error "Unknown NETWORK '${NETWORK}'. Use 'testnet' or 'mainnet'."
        ;;
esac

# ── Check dependencies ────────────────────────────────────────────────────────
for cmd in cargo soroban; do
    command -v "${cmd}" &>/dev/null || error "'${cmd}' not found. Install it first."
done

# ── Derive admin keypair ──────────────────────────────────────────────────────
if [[ -z "${ADMIN_SECRET:-}" ]]; then
    info "No ADMIN_SECRET set — generating a fresh keypair for testnet..."
    ADMIN_SECRET="$(soroban keys generate --no-fund civica-admin --network "${NETWORK}" 2>/dev/null || true)"
    ADMIN_SECRET="$(soroban keys show civica-admin)"
fi

ADMIN_PUBLIC="$(echo "${ADMIN_SECRET}" | soroban keys public --secret-key)"
info "Admin public key: ${ADMIN_PUBLIC}"

# ── Fund admin on testnet (Friendbot) ─────────────────────────────────────────
if [[ "${NETWORK}" == "testnet" ]]; then
    info "Funding admin account via Friendbot..."
    curl -sf "https://friendbot.stellar.org?addr=${ADMIN_PUBLIC}" \
        -o /dev/null && success "Account funded" \
        || warn "Friendbot returned an error (account may already be funded)"
fi

# ── Build contract WASM ───────────────────────────────────────────────────────
info "Building contract WASM (release profile)..."
cd "${ROOT_DIR}"

cargo build \
    --release \
    --target wasm32-unknown-unknown \
    --package civica-dao

WASM_PATH="${ROOT_DIR}/target/wasm32-unknown-unknown/release/civica_dao.wasm"
[[ -f "${WASM_PATH}" ]] || error "WASM not found at expected path: ${WASM_PATH}"
WASM_SIZE=$(du -sh "${WASM_PATH}" | cut -f1)
success "WASM built: ${WASM_PATH} (${WASM_SIZE})"

# ── Optimise WASM (optional — requires wasm-opt from binaryen) ───────────────
if command -v wasm-opt &>/dev/null; then
    info "Optimising WASM with wasm-opt..."
    OPTIMISED_WASM="${ROOT_DIR}/target/civica_dao_optimised.wasm"
    wasm-opt -Oz "${WASM_PATH}" -o "${OPTIMISED_WASM}"
    WASM_PATH="${OPTIMISED_WASM}"
    success "Optimised WASM: $(du -sh "${WASM_PATH}" | cut -f1)"
else
    warn "wasm-opt not found — skipping optimisation (install binaryen for smaller WASM)"
fi

# ── Upload WASM to network ────────────────────────────────────────────────────
info "Uploading WASM to ${NETWORK}..."
WASM_HASH="$(soroban contract upload \
    --wasm "${WASM_PATH}" \
    --source "${ADMIN_SECRET}" \
    --rpc-url "${RPC_URL}" \
    --network-passphrase "${NETWORK_PASSPHRASE}")"

success "WASM uploaded — hash: ${WASM_HASH}"

# ── Deploy contract instance ──────────────────────────────────────────────────
info "Deploying contract instance..."
CONTRACT_ID="$(soroban contract deploy \
    --wasm-hash "${WASM_HASH}" \
    --source "${ADMIN_SECRET}" \
    --rpc-url "${RPC_URL}" \
    --network-passphrase "${NETWORK_PASSPHRASE}")"

success "Contract deployed — ID: ${CONTRACT_ID}"

# ── Initialise contract ───────────────────────────────────────────────────────
info "Initialising Civica DAO contract..."
soroban contract invoke \
    --id "${CONTRACT_ID}" \
    --source "${ADMIN_SECRET}" \
    --rpc-url "${RPC_URL}" \
    --network-passphrase "${NETWORK_PASSPHRASE}" \
    -- initialize \
    --admin "${ADMIN_PUBLIC}" \
    --initial_supply "${INITIAL_SUPPLY}" \
    --quorum "${QUORUM}" \
    --voting_period "${VOTING_PERIOD}" \
    --timelock_delay "${TIMELOCK_DELAY}"

success "Contract initialised with ${INITIAL_SUPPLY} tokens, quorum=${QUORUM}, vp=${VOTING_PERIOD}s, tl=${TIMELOCK_DELAY}s"

# ── Verify deployment ─────────────────────────────────────────────────────────
info "Verifying deployment — reading total_supply..."
SUPPLY="$(soroban contract invoke \
    --id "${CONTRACT_ID}" \
    --rpc-url "${RPC_URL}" \
    --network-passphrase "${NETWORK_PASSPHRASE}" \
    -- total_supply)"

[[ "${SUPPLY}" == *"${INITIAL_SUPPLY}"* ]] \
    && success "Verified total_supply = ${SUPPLY}" \
    || warn "Supply mismatch: got ${SUPPLY}, expected ${INITIAL_SUPPLY}"

# ── Write deployment artifacts ────────────────────────────────────────────────
DEPLOY_FILE="${ROOT_DIR}/scripts/deployment.env"
cat > "${DEPLOY_FILE}" << EOF
# Civica DAO deployment artifacts — $(date -u '+%Y-%m-%dT%H:%M:%SZ')
NETWORK=${NETWORK}
RPC_URL=${RPC_URL}
CONTRACT_ID=${CONTRACT_ID}
WASM_HASH=${WASM_HASH}
ADMIN_PUBLIC=${ADMIN_PUBLIC}
INITIAL_SUPPLY=${INITIAL_SUPPLY}
QUORUM=${QUORUM}
VOTING_PERIOD=${VOTING_PERIOD}
TIMELOCK_DELAY=${TIMELOCK_DELAY}
EOF

success "Deployment artifacts written to ${DEPLOY_FILE}"

# ── Summary ───────────────────────────────────────────────────────────────────
echo ""
echo -e "${GREEN}════════════════════════════════════════════════════${NC}"
echo -e "${GREEN}  Civica DAO deployed successfully!${NC}"
echo -e "${GREEN}════════════════════════════════════════════════════${NC}"
echo ""
echo "  Network     : ${NETWORK}"
echo "  Contract ID : ${CONTRACT_ID}"
echo "  WASM Hash   : ${WASM_HASH}"
echo "  Admin       : ${ADMIN_PUBLIC}"
echo ""
echo "  Add these to your frontend .env.local:"
echo "    NEXT_PUBLIC_CONTRACT_ID=${CONTRACT_ID}"
echo "    NEXT_PUBLIC_NETWORK=${NETWORK}"
echo "    NEXT_PUBLIC_RPC_URL=${RPC_URL}"
echo ""
