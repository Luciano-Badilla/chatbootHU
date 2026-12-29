<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use App\Models\User;

class Chat extends Model
{
    use HasFactory;

    protected $fillable = [
        'contact_id',
        'channel',
        'webchat_token',
        'webchat_last_seen_at',
        'bot_flow_id',
        'bot_node_id',
        'title',
        'tag',
        'status',
        'attention_status',
        'bot_enabled',
        'operator_id',
        'assigned_at',
        'closed_at',
        'closed_by',
        'closed_by_user_id',
        'last_operator_id',
        'last_operator_message_at',
        'bot_step',
        'bot_state',
        'last_user_message_at',
    ];


    protected $casts = [
        'bot_enabled' => 'boolean',
        'bot_state' => 'array',
        'last_user_message_at' => 'datetime',
        'last_operator_message_at' => 'datetime',
        'webchat_last_seen_at' => 'datetime',
        'assigned_at' => 'datetime',
        'closed_at' => 'datetime',
    ];

    protected static function booted(): void
    {
        // La reprogramación termina al cerrar o archivar el chat, venga de donde venga el cierre.
        static::saving(function (Chat $chat) {
            if ($chat->status !== 'closed') {
                return;
            }

            if (in_array($chat->tag, ['reprogramacion', 'sin_respuesta'], true)) {
                $chat->tag = null;
            }

            $state = $chat->bot_state;
            if (is_array($state) && array_key_exists('reprogramacion', $state)) {
                unset($state['reprogramacion']);
                $chat->bot_state = $state;
            }
        });
    }

    public function contact()
    {
        return $this->belongsTo(Contact::class);
    }

    public function messages()
    {
        return $this->hasMany(Message::class);
    }

    public function botFlow()
    {
        return $this->belongsTo(\App\Models\BotFlow::class, 'bot_flow_id');
    }

    public function botNode()
    {
        return $this->belongsTo(\App\Models\BotNode::class, 'bot_node_id');
    }

    public function operator()
    {
        return $this->belongsTo(User::class, 'operator_id');
    }

    public function lastOperator()
    {
        return $this->belongsTo(User::class, 'last_operator_id');
    }
}
