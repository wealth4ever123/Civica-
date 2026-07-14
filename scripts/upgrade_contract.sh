#!/usr/bin/env bash
# =============================================================================
# scripts/upgrade_contract.sh
# Civica DAO — Contract Upgrade Script
#
# Usage:
#   ./scripts/upgrade_contract.sh
#
# Reads CONTRACT_ID and ADMIN_SECRET from scripts/deployment.env + .env
# Builds new WASM, uploads it, then calls upgrade() on the live contract.
# =============================================================================

set -euo pipefail

RED='\033[0;31m'; GREEN='\033[0;32m'; CYAN='\033[0;36m'; NC='\033[0m'
info()    { echo -e "${CYAN}[INFO]${NC}  $*"; }
success() { echo -e "${GREEN}[OK]${NC}    $*"; }
error()   { echo -e "${RED}[ERROR]${NC} $*" >&2; exit 1; }

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"

# Load previous deployment
[[ -f "${SCRIPT_DIR}/deployment.env" ]] || error "deployment.env not found — run deploy_testnet.sh first"
# shellcheck disable=SC1090
set -o allexport
source "${SCRIPT_DIR}/deployment.env"
[[ -f "${ROOT_DIR}/.env" ]] && source "${ROOT_DIR}/.env"
set +o allexport

[[ -n "${ADMIN_SECRET:-}" ]] || error "ADMIN_SECRET not set"
[[ -n "${CONTRACT_ID:-}" ]]  || error "CONTRACT_ID not set"

info "Building new WASM..."
cd "${ROOT_DIR}"
cargo build --release --target wasm32-unknown-unknown --package civica-dao

WASM_PATH="${ROOT_DIR}/target/wasm32-unknown-unknown/release/civica_dao.wasm"

info "Uploading new WASM..."
NEW_WASM_HASH="$(soroban contract upload \
    --wasm "${WASM_PATH}" \
    --source "${ADMIN_SECRET}" \
    --rpc-url "${RPC_URL}" \
    --network-passphrase "${NETWORK_PASSPHRASE:-Test SDF Network ; September 2015}")"

success "New WASM hash: ${NEW_WASM_HASH}"

info "Calling upgrade() on contract ${CONTRACT_ID}..."
soroban contract invoke \
    --id "${CONTRACT_ID}" \
    --source "${ADMIN_SECRET}" \
    --rpc-url "${RPC_URL}" \
    --network-passphrase "${NETWORK_PASSPHRASE:-Test SDF Network ; September 2015}" \
    -- upgrade \
    --caller "${ADMIN_PUBLIC}" \
    --new_wasm_hash "${NEW_WASM_HASH}"

# Update artifact file
sed -i "s/^WASM_HASH=.*/WASM_HASH=${NEW_WASM_HASH}/" "${SCRIPT_DIR}/deployment.env"

success "Contract upgraded to WASM hash ${NEW_WASM_HASH}"
