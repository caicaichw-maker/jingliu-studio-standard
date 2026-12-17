/** Use the top layer so a confirmation also works over an open editor or popover. */
export function confirmStudioDelete(message: string): Promise<boolean> {
  const dialog = document.createElement('dialog')
  dialog.className = 'jls-confirm'
  dialog.setAttribute('aria-label', '确认删除')
  const description = document.createElement('p')
  description.textContent = message
  const actions = document.createElement('form')
  actions.method = 'dialog'
  const cancel = document.createElement('button')
  cancel.className = 'jls-btn-ghost'
  cancel.autofocus = true
  cancel.textContent = '取消'
  cancel.value = 'cancel'
  const remove = document.createElement('button')
  remove.className = 'jls-btn-ghost'
  remove.value = 'delete'
  remove.textContent = '确认删除'
  actions.append(cancel, remove)
  dialog.append(description, actions)
  document.body.append(dialog)
  return new Promise(resolve => {
    dialog.onclose = () => {
      dialog.remove()
      resolve(dialog.returnValue === 'delete')
    }
    dialog.showModal()
  })
}
