// Small terminal-styled dialogs: confirm (yes/no) and prompt (one text field).
let open = null; // the dialog currently shown, if any

export const isDialogOpen = () => !!open;

function dialog({ title, text, field, okLabel = 'OK', cancelLabel = 'Cancel', danger = false }) {
  return new Promise((resolve) => {
    const modal = document.createElement('div');
    modal.className = 'modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');

    const box = document.createElement('div');
    box.className = 'modal-box dialog-box';
    const head = document.createElement('div');
    head.className = 'modal-title';
    head.textContent = title;
    const body = document.createElement('div');
    body.className = 'modal-body';
    if (text) body.append(Object.assign(document.createElement('p'), { textContent: text }));

    let inputEl = null;
    if (field) {
      inputEl = Object.assign(document.createElement('input'), { type: 'text', value: field.value || '', maxLength: 60, className: 'field' });
      inputEl.setAttribute('aria-label', field.label);
      const label = Object.assign(document.createElement('label'), { className: 'field-label' });
      label.append(Object.assign(document.createElement('span'), { className: 'dim small', textContent: field.label }), inputEl);
      body.append(label);
    }

    const actions = document.createElement('div');
    actions.className = 'modal-actions';
    const cancel = Object.assign(document.createElement('button'), { type: 'button', className: 'btn', textContent: cancelLabel });
    const ok = Object.assign(document.createElement('button'), { type: 'button', className: 'btn primary' + (danger ? ' danger' : ''), textContent: okLabel });
    actions.append(cancel, ok);
    box.append(head, body, actions);
    modal.append(box);
    document.getElementById('screen').append(modal);

    const close = (result) => {
      modal.remove();
      open = null;
      resolve(result);
    };
    const confirm = () => close(field ? inputEl.value.trim() || null : true);
    const dismiss = () => close(field ? null : false);
    ok.addEventListener('click', confirm);
    cancel.addEventListener('click', dismiss);
    modal.addEventListener('click', (e) => { if (e.target === modal) dismiss(); });
    modal.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); dismiss(); }
      if (e.key === 'Enter' && e.target === inputEl) { e.preventDefault(); confirm(); }
    });
    open = modal;
    if (inputEl) { inputEl.focus(); inputEl.select(); } else ok.focus();
  });
}

export const confirmDialog = (opts) => dialog(opts);
export const promptDialog = (opts) => dialog({ okLabel: 'Save', ...opts, field: { label: opts.label, value: opts.value } });
