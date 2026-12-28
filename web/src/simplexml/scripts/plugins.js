// Les deux greffons jQuery que Splunk offre à ses scripts : `modal` et `tooltip`.
export function plugins($) {
  $.fn.modal = function (action = 'show') {
    return this.each((_, node) => {
      const box = $(node);
      const shown = box.hasClass('in');
      const next = typeof action === 'object' ? action.show !== false : action === 'toggle' ? !shown : action === 'show';
      if (next === shown) return;
      if (!next) {
        box.removeClass('in').hide().trigger('hidden').trigger('hidden.bs.modal').off('.sxmodal');
        $('.modal-backdrop').remove();
        return;
      }
      $('<div class="modal-backdrop"></div>').appendTo(document.body).on('click', () => box.modal('hide'));
      box.addClass('in').show().attr({ tabindex: '-1', 'aria-modal': 'true' }).trigger('shown').trigger('shown.bs.modal').trigger('focus');
      box.on('click.sxmodal', '[data-dismiss="modal"]', () => box.modal('hide')).on('keydown.sxmodal', (e) => e.key === 'Escape' && box.modal('hide'));
    });
  };
  // L'attribut `title` suffit : le navigateur montre l'infobulle.
  $.fn.tooltip = function (options) {
    const title = typeof options === 'object' && options?.title;
    return title ? this.attr('title', typeof title === 'function' ? title.call(this[0]) : title) : this;
  };
}
