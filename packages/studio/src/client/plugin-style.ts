export const PLUGIN_STYLE = `
.dsh-st-card{list-style:none;border:0;background:none;padding:0}
.dsh-st-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:0 0 6px}
.dsh-st-head-text{flex:1;min-width:0;display:flex;flex-direction:column;gap:4px}
.dsh-st-title{display:block;font-size:15px;font-weight:600;line-height:1.4;color:var(--dsw-alias-label-primary,inherit)}
.dsh-st-desc{display:block;font-size:13px;line-height:1.5;color:var(--dsw-alias-label-tertiary)}
.dsh-st-body{padding:0}
.dsh-st-field{display:flex;flex-direction:column;gap:6px;padding:12px 0}
.dsh-st-field + .dsh-st-field{border-top:0.5px solid var(--dsw-alias-border-l2)}
.dsh-st-label{font-size:13px;font-weight:500;color:var(--dsw-alias-label-primary,inherit)}
.dsh-st-input{box-sizing:border-box;width:100%;height:34px;padding:0 12px;font-size:13px;border:0.5px solid var(--dsw-alias-border-l4);border-radius:var(--dsw-radius-md,6px);background:var(--dsw-alias-bg-layer-3,transparent);color:inherit;outline:none;transition:border-color .15s}
.dsh-st-input:focus{border-color:var(--dsw-alias-brand-primary)}
.dsh-st-textarea{resize:vertical;min-height:56px;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;line-height:1.5}
.dsh-st-input-group{display:flex;gap:8px;align-items:center}
.dsh-st-file-row{display:flex;align-items:center;gap:10px;min-width:0}
.dsh-st-file-input{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;clip-path:inset(50%)}
.dsh-st-file-button{appearance:none;flex:none;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;padding:7px 12px;background:var(--dsw-alias-bg-layer-3);color:var(--dsw-alias-label-secondary,inherit);font-size:13px;cursor:pointer;transition:background .15s,border-color .15s}
.dsh-st-file-button:hover{background:var(--dsw-alias-bg-layer-2);border-color:var(--dsw-alias-label-dimmed)}
.dsh-st-file-button:focus-within{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.dsh-st-file-name{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-secondary,inherit);font-size:12px}
.dsh-st-workflow-list{list-style:none;margin:0;padding:0;display:grid;gap:8px}
.dsh-st-workflow-row{display:flex;flex-direction:column;gap:6px;padding:8px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px}
.dsh-st-workflow-main{display:flex;align-items:center;gap:8px}
.dsh-st-workflow-active{display:inline-flex;align-items:center;cursor:pointer;flex:none}
.dsh-st-workflow-active input[type=radio]{width:15px;height:15px;accent-color:var(--dsw-alias-brand-primary);margin:0;cursor:pointer}
.dsh-st-workflow-name{flex:1;min-width:0}
.dsh-st-btn-reset{appearance:none;border:0.5px solid var(--dsw-alias-border-l4);border-radius:var(--dsw-radius-md,6px);padding:5px 12px;background:var(--dsw-alias-bg-layer-3);color:var(--dsw-alias-label-secondary,inherit);font:inherit;font-size:13px;cursor:pointer;white-space:nowrap;transition:background .15s,border-color .15s}
.dsh-st-btn-reset:hover{background:var(--dsw-alias-bg-layer-2);border-color:var(--dsw-alias-label-dimmed)}
.dsh-st-hint, .dsh-st-status{margin:0;color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:1.4}
.dsh-st-link{color:var(--dsw-alias-brand-primary);text-decoration:none;white-space:nowrap}
.dsh-st-link:hover{text-decoration:underline}
.dsh-st-hint-error{color:var(--dsw-alias-state-error-primary)}
.dsh-st-status-error{color:var(--dsw-alias-state-error-primary);font-weight:500}
.dsh-st-check-row{display:flex;align-items:center;gap:8px;cursor:pointer}
.dsh-st-check-row input[type=checkbox]{width:15px;height:15px;accent-color:var(--dsw-alias-brand-primary);margin:0}
.dsh-st-model-picker{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:8px 12px;max-height:180px;overflow-y:auto;padding:2px 0}
.dsh-st-model-picker .dsh-st-check-row{min-width:0}
.dsh-st-model-option{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px}
.dsh-st-model-default{flex:none;color:var(--dsw-alias-label-tertiary);font-size:11px}
.dsh-st-save{appearance:none;border:0;border-radius:var(--dsw-radius-md,6px);padding:5px 14px;background:var(--dsw-alias-label-primary);color:var(--dsw-alias-bg-layer-3);font:inherit;font-size:13px;font-weight:400;cursor:pointer;transition:opacity .15s}
.dsh-st-save:disabled{opacity:.4;cursor:default}
.dsh-st-providers{display:flex;flex-direction:column;margin-top:12px;overflow:hidden;border:1px solid var(--dsw-alias-border-l2);border-radius:10px;background:var(--dsw-alias-bg-layer-3,transparent)}
.dsh-st-provider-row{border:0;background:none;padding:0 14px}
.dsh-st-provider-row + .dsh-st-provider-row{border-top:1px solid var(--dsw-alias-border-l2)}
.dsh-st-provider-head-row{display:flex;align-items:center;gap:8px;min-height:48px}
.dsh-st-provider-head{flex:1;min-width:0;width:100%;min-height:48px;appearance:none;border:0;background:none;font:inherit;color:inherit;text-align:left;cursor:pointer;display:flex;align-items:center;gap:10px;padding:0}
.dsh-st-channel-add.dsh-st-btn-secondary{display:inline-flex;align-items:center;justify-content:center;flex:none;box-sizing:border-box;width:26px;height:26px;padding:0;border:0;border-radius:7px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-tertiary);line-height:1;transition:background .15s,color .15s}
.dsh-st-channel-add.dsh-st-btn-secondary:hover:not(:disabled){border:0;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary,inherit)}
.dsh-st-channel-add svg{width:14px;height:14px}
.dsh-st-provider-head:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:2px;border-radius:var(--dsw-radius-sm,4px)}
.dsh-st-provider-head:hover .dsh-st-provider-name{color:var(--dsw-alias-label-primary,inherit)}
.dsh-st-provider-head:hover .dsh-st-provider-chevron{color:var(--dsw-alias-label-primary,inherit)}
.dsh-st-provider-name{flex:1;min-width:0;font-size:13px;font-weight:550;line-height:20px;color:var(--dsw-alias-label-primary,inherit);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dsh-st-provider-chevron{display:inline-flex;align-items:center;justify-content:center;flex:none;width:20px;height:20px;color:var(--dsw-alias-label-tertiary);transition:transform .16s,color .15s}
.dsh-st-provider-chevron-open{transform:rotate(180deg)}
.dsh-st-provider-body{border-top:0;padding:0 0 14px}
.dsh-st-badge{flex:none;display:inline-flex;align-items:center;gap:5px;box-sizing:border-box;min-height:22px;padding:1px 8px;border:1px solid transparent;border-radius:6px;font-size:11px;font-weight:500;line-height:18px;color:var(--dsw-alias-label-secondary,inherit);white-space:nowrap;max-width:60%;overflow:hidden;text-overflow:ellipsis}
.dsh-st-badge-dot{width:5px;height:5px;border-radius:50%;background:currentColor;flex:none}
.dsh-st-badge-ok{border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 20%,transparent);color:var(--dsw-alias-state-success-primary);background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 8%,transparent)}
.dsh-st-badge-missing{border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 18%,transparent);color:var(--dsw-alias-state-error-primary);background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 6%,transparent)}
.dsh-st-badge-neutral{border-color:var(--dsw-alias-border-l2);color:var(--dsw-alias-label-tertiary);background:var(--dsw-alias-bg-layer-2,transparent)}
.dsh-st-badge-checking .dsh-st-badge-dot{animation:dsh-st-pulse 1s ease-in-out infinite}
@keyframes dsh-st-pulse{50%{opacity:.25}}
.dsh-st-radios{display:flex;flex-wrap:wrap;gap:8px}
.dsh-st-radio{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--dsw-alias-border-l2);border-radius:999px;padding:5px 12px;cursor:pointer;font-size:12.5px;color:var(--dsw-alias-label-secondary,inherit);transition:border-color .15s,background .15s}
.dsh-st-radio:hover{border-color:var(--dsw-alias-label-dimmed)}
.dsh-st-radio-checked{border-color:var(--dsw-alias-brand-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 8%,transparent);color:var(--dsw-alias-label-primary,inherit)}
.dsh-st-radio input[type=radio]{width:14px;height:14px;accent-color:var(--dsw-alias-brand-primary);margin:0;cursor:pointer}
.dsh-st-row-actions{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:14px;flex-wrap:wrap}
.dsh-st-row-buttons{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.dsh-st-btn-secondary{appearance:none;border:0.5px solid var(--dsw-alias-border-l4);border-radius:var(--dsw-radius-md,6px);padding:5px 14px;background:var(--dsw-alias-bg-layer-3);color:var(--dsw-alias-label-secondary,inherit);font:inherit;font-size:13px;cursor:pointer;white-space:nowrap;transition:background .15s,border-color .15s,opacity .15s}
.dsh-st-btn-secondary:hover:not(:disabled){background:var(--dsw-alias-bg-layer-2);border-color:var(--dsw-alias-label-dimmed)}
.dsh-st-btn-secondary:disabled{opacity:.45;cursor:default}
.dsh-st-btn-danger{color:var(--dsw-alias-state-error-primary);border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 40%,transparent)}
.dsh-st-btn-danger:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 8%,transparent);border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 60%,transparent)}
.dsh-st-section{display:flex;flex-direction:column;gap:6px;margin-top:20px;padding-top:14px;border-top:0.5px solid var(--dsw-alias-border-l2)}
.dsh-st-section-title{font-size:13px;font-weight:500;line-height:1.5;color:var(--dsw-alias-label-primary,inherit)}
.dsh-st-status-readonly{color:var(--dsw-alias-label-tertiary);font-style:italic}
@keyframes dsh-st-spin{to{transform:rotate(360deg)}}
@keyframes dsh-st-spin{to{transform:rotate(360deg)}}

`
