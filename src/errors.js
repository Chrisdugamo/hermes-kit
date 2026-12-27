class BoardError extends Error {
  code;
  constructor(code, message) {
    super(message);
    this.name = "BoardError";
    this.code = code;
  }
}
class HandoffContractError extends BoardError {
  constructor(message) {
    super("handoff_contract", message);
    this.name = "HandoffContractError";
  }
}
export {
  BoardError,
  HandoffContractError
};
